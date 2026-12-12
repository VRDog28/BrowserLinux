
async function readInput(promptText = "") {
    return new Promise(resolve => {
        let inputBuffer = "";

        function render() {
            currentLine.textContent = promptText + inputBuffer;
            const theme = window.shell?.theme ?? [];
            currentLine.style.color           = theme[0] ?? "white";
            currentLine.style.backgroundColor = theme[1] ?? "black";
            currentLine.style.fontSize        = theme[3] ?? "14px";
            currentLine.style.fontFamily      = getComputedStyle(document.body).fontFamily;
        }

        function onKey(e) {
            if (e.ctrlKey || e.metaKey || e.altKey) return;

            if (e.key === "Enter") {
                window.removeEventListener("keydown", onKey);
                resolve(inputBuffer.trim());
                return;
            }
            if (e.key === "Backspace") {
                inputBuffer = inputBuffer.slice(0, -1);
                render();
                return;
            }
            if (e.key.length === 1) {
                inputBuffer += e.key;
                render();
            }
        }

        const currentLine = document.createElement("div");
        screen.appendChild(currentLine);
        render();
        setTimeout(() => window.addEventListener("keydown", onKey), 0);
    });
}


function getPartitionNumberByName(name) {
    const lines = window.fs1Text.split("\n").map(l => l.trimEnd());
    for (const line of lines) {
        if (line === "fs2")   continue;
        if (line === "--end") break;
        if (line.startsWith("--")) continue;

        const spaceIdx = line.indexOf(" ");
        if (spaceIdx === -1) continue;

        const num       = line.slice(0, spaceIdx).trim();
        const entryName = line.slice(spaceIdx + 1).trim();

        if (entryName === name && /^\d+$/.test(num)) {
            return Number(num);
        }
    }
    return -1;
}


function findPartitionHeaderIndex(partitionNumber) {
    const lines = window.fs1Text.split("\n").map(l => l.trimEnd());

    for (let i = 0; i < lines.length; i++) {
        if (!lines[i].startsWith("--partition")) continue;

        const parts = lines[i].split(" ");
        if (Number(parts[1]) === partitionNumber) return i;


        const len = Number(parts[2]);
        if (!isNaN(len)) i += len;
    }
    return -1;
}


function isValidPartitionName(name) {
    return typeof name === "string" && name.length > 0 && !/\s/.test(name);
}


function partitionNameExists(name) {
    return getPartitionNumberByName(name) !== -1;
}



async function createPartition(partname) {
    if (!isValidPartitionName(partname)) {
        await write("fdisk: Invalid partition name (no spaces, non-empty)\n");
        return;
    }
    if (partitionNameExists(partname)) {
        await write(`fdisk: Partition '${partname}' already exists\n`);
        return;
    }

    const lines = window.fs1Text.split("\n").map(l => l.trimEnd());


    let headerInsertIndex = -1;
    let partitionCount = 0;

    for (let i = 0; i < lines.length; i++) {
        const l = lines[i];
        if (l === "fs2") { headerInsertIndex = i + 1; continue; }
        if (l === "--end") { if (headerInsertIndex === -1) headerInsertIndex = i; break; }
        if (l.startsWith("--")) continue;
        partitionCount++;
    }

    if (headerInsertIndex === -1) {
        await write("fdisk: Corrupt fs1 header – cannot create partition\n");
        return;
    }


    lines.splice(headerInsertIndex + partitionCount, 0, `${partitionCount} ${partname}`);


    const body = [
        `--partition ${partitionCount} 5`,
        "fs1",
        "--folders",
        "--files",
        "--meta",
        "--end",
    ];
    lines.push(...body);

    window.fs1Text = lines.join("\n");


    await write(`fdisk: Partition '${partname}' created as #${partitionCount}\n`);
}



async function deletePartition(partname) {
    if (!isValidPartitionName(partname)) {
        await write("fdisk: Invalid partition name\n");
        return;
    }

    const partNum = getPartitionNumberByName(partname);
    if (partNum === -1) {
        await write(`fdisk: Partition '${partname}' not found\n`);
        return;
    }


    if (Object.values(window.fsmounts ?? {}).some(m => m.partition === partNum)) {
        await write("fdisk: Cannot delete a mounted partition\n");
        return;
    }


    let lines = window.fs1Text.split("\n").map(l => l.trimEnd());


    const headerIdx = findPartitionHeaderIndex(partNum);
    if (headerIdx === -1) {
        await write(`fdisk: Partition body for '${partname}' not found (header only?)\n`);

    } else {
        const bodyLen = Number(lines[headerIdx].split(" ")[2]) || 0;
        lines.splice(headerIdx, bodyLen + 1);
    }


    const entryIdx = lines.findIndex(l => {
        const spaceIdx = l.indexOf(" ");
        if (spaceIdx === -1) return false;
        const num  = l.slice(0, spaceIdx).trim();
        const name = l.slice(spaceIdx + 1).trim();
        return name === partname && Number(num) === partNum;
    });

    if (entryIdx !== -1) {
        lines.splice(entryIdx, 1);
    } else {
        await write("fdisk: Warning – header entry not found, body removed anyway\n");
    }

    window.fs1Text = lines.join("\n");


    try {
        if (window.currentPartition === partNum) {
            window.fs = {};
        }
    } catch (e) {
        await write(`fdisk: fs parse error after delete – ${e.message}\n`);
    }

    await write(`fdisk: Partition '${partname}' (#${partNum}) deleted\n`);
}

if (shell.userPermission < 4) {
    write("fdisk: Permission Denied!\n");
    return 1;
}


shell.inputMode = "fdisk";
saveFS1();

while (true) {
    const input = await readInput("> ");

    if (input === "exit") break;

    if (input === "list") {
        const lines = window.fs1Text.split("\n").map(l => l.trimEnd());
        let found = false;
        for (const line of lines) {
            if (line === "fs2")   continue;
            if (line === "--end") break;
            if (line.startsWith("--")) continue;
            await write(line + "\n");
            found = true;
        }
        if (!found) await write("(no partitions)\n");
        continue;
    }

    if (input.startsWith("create")) {
        const args    = input.split(/\s+/);
        const partname = args[1] ?? "default";
        await createPartition(partname);
        continue;
    }

    if (input.startsWith("delete")) {
        const args = input.split(/\s+/);
        if (!args[1]) {
            await write("fdisk: Usage: delete <name>\n");
        } else {
            await deletePartition(args[1]);
        }
        continue;
    }

    if (input === "help") {
        await write("Commands: create <name>  delete <name>  list  exit\n");
        continue;
    }

    if (input !== "") {
        await write(`fdisk: Unknown command '${input}' – try 'help'\n`);
    }
}

shell.inputMode = "command";


try {
    const writable = await fs1FileHandle.createWritable();
    await writable.write(window.fs1Text);
    await writable.close();
    console.log("[fdisk] Saved successfully");
} catch (e) {
    console.error("[fdisk] Failed to save:", e);
    await write(`fdisk: Warning – changes could not be written to disk: ${e.message}\n`);
}
