let bypass = shell.dump.includes("enterprise");
if (bypass || shell.userPermission !== 4) {
    write("powerwash: permission denied\n");
    return;
}
write("Are you sure you want to powerwash this device?\n");
sap.play("C4")
await executeCommand('read -p "(y/n): " REPLY');
if (window.shell.REPLY && window.fs.files["/dev/sda"]) {
    if (window.shell.REPLY == "y") await powerwash();
}
async function powerwash() {
    inputMode = "None";
    write("powerwash: powerwashing device...\n");

    const raw = window.fs.files["/dev/sda"];

    if (!raw || raw === "*") {
        write("powerwash: no valid system image in /dev/sda\n");
        sap.play("B3")
        return;
    }

    const fsObj = window.fs;

    const totalFolders = fsObj.folders.length;
    const totalFiles = Object.keys(fsObj.files).length;
    const totalMeta = Object.keys(fsObj.meta).length;

    const totalSteps = totalFolders + totalFiles + totalMeta;

    let done = 0;

    function renderProgress() {
        const percent = Math.floor((done / totalSteps) * 100) || 0;
        const barLength = 30;
        const filled = Math.floor((percent / 100) * barLength);
        const bar = "[" + "#".repeat(filled) + "-".repeat(barLength - filled) + "]";

        write(`\r ${bar} ${percent}%`);
    }

    for (const folder of [...fsObj.folders]) {
        fsObj.folders = fsObj.folders.filter(f => f !== folder);
        write(`\n${folder} removed`);
        done++;
        renderProgress();
        await wait(100);
    }

    for (const path of Object.keys(fsObj.files)) {
        delete fsObj.files[path];
        write(`\n${path} removed`);
        done++;
        renderProgress();
        await wait(100);
    }

    for (const path of Object.keys(fsObj.meta)) {
        delete fsObj.meta[path];
        write(`\nmeta ${path} removed`);
        done++;
        renderProgress();
        await wait(100);
    }

    done = totalSteps;

    write("\n\npowerwash: restoring system...\n");

    await wait(500);

    window.fs1Text = raw
    const writable = await fs1FileHandle.createWritable();
    await writable.write(window.fs1Text);
    await writable.close();

    sap.play("E5")

    write("\n\npowerwash: complete.\n");
    await wait(500);

    location.reload();
}
return;
