const screen = document.getElementById("screen");
const startTime = Date.now();
let active = ["/krnl/kernel.js"];
let saveTimeout = null;
let saveLock = false;
let savePending = false;
function scrollToBottom() {
    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            window.scrollTo(0, document.documentElement.scrollHeight);
        });
    });
}
async function kernelPanic(reason) {
    clear();
    const styleEl = document.createElement("style");
    styleEl.innerHTML = `body, #screen { font-family: ClassicConsole, monospace !important; }`;
    document.head.appendChild(styleEl);
    const time = new Date().toISOString();
    write(`Kernel panic -- ${reason}\n`)
    write("CPU: Unknown\n");
    write("Memory: 500MB\n");
    write("Press CTRL and R to restart\n");
    write(`Detected OS version: ${window.version || "Unknown"}\n`);
    write(`Time: ${time}\n`);
    return;
}
function log(header, text, save = false) {
    const logPath = "/var/syslog.log"
    if (!fs.folders.includes("/var")) {
        fs.folders.push("/var");
    }
    if (!fs.files.hasOwnProperty(logPath)) {
        fs.files[logPath] = "";
    }
    const lines = text.split("\n");
    const entry = lines.map(line => `${header}: ${line}`).join("\n") + "\n";
    fs.files[logPath] += entry;
}
function clear() {
    screen.innerHTML = "";
}
function newline() {
    screen.appendChild(document.createElement("br"));
}
function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}
function formatTime(ms) {
    const totalSeconds = Math.floor(ms / 1000);
    const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
    const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
    const seconds = String(totalSeconds % 60).padStart(2, '0');
    return `${hours}:${minutes}:${seconds}`;
}

let fs = window.fs || {
    folders: [],
    files: {},
    meta: {}
};
let fs1FileHandle = window.fs1FileHandle || null;

function parseHelper(text, partition=2) {
    const lines = text.split("\n").map(l => l.trimEnd());
    let result = "";
    let name
    let start
    let i = 0
    let skip = 0
    let length = 0
    for (const line of lines) {
        if (skip > 0) {
            i++;
            skip--;
            continue;
        }
        if (line.startsWith("--partition") && skip == 0) {
            if (Number(line.split(" ")[1]) == partition) {
                start = i + 1;
                length = Number(line.split(" ")[2]);
                break;
            } else {
                skip = Number(line.split(" ")[2])
            }
        }
        i++
    }
    let index = 0;
    for (const line of lines) {
        if (index == start) {

            for (let i = 0; i < length; i++) {
                result = result + lines[start + i] + "\n";
            }
            break;
        }
        index++;
    }

    if (result) {
        return result;
    }
}
function parseFS1(text) {
    const lines = text.split("\n").map(l => l.trim());
    let i = 0;
    const parsedFS = {
        folders: [],
        files: {},
        meta: {}
    };

    while (i < lines.length) {
        const line = lines[i];
        if (line === "--folders") {
            i++;
            while (i < lines.length && !lines[i].startsWith("--")) parsedFS.folders.push(lines[i++]);
        } else if (line === "--files") {
            i++;
            while (i < lines.length && !lines[i].startsWith("--")) {
                const path = lines[i++],
                    count = parseInt(lines[i++]),
                    content = [];
                for (let j = 0; j < count; j++) content.push(lines[i++]);
                parsedFS.files[path] = content.join("\n");
            }
        } else if (line == "--meta") {
            i++;
            while (i < lines.length && !lines[i].startsWith("--")) {
                const path = lines[i++],
                    count = parseInt(lines[i++]),
                    meta = {};
                for (let j = 0; j < count; j++) {
                    const [k, v] = lines[i++].split("=");
                    meta[k.toLowerCase()] = v;
                }
                parsedFS.meta[path] = meta;
            }
        } else i++;
    }
    return parsedFS;
}


async function _flushToDisk(text) {
    if (!fs1FileHandle) {
        console.warn("[fs1] no file handle – skipping disk write");
        return;
    }
    let writable;
    try {
        writable = await fs1FileHandle.createWritable();
        await writable.write(text);
        await writable.close();
    } catch (e) {
        try { await writable?.abort(); } catch (_) {}
        throw e;
    }
}


function applyPartitionLines(fs1Text, prelines, partition) {
    if (!Array.isArray(prelines))                          throw new Error("prelines must be an array");
    if (typeof partition !== "number" || isNaN(partition)) throw new Error(`invalid partition: ${partition}`);
    console.log("DEBUG: " + partition)
    const lines = fs1Text.split("\n").map(l => l.trimEnd());

    let headerIdx  = -1;
    let bodyStart  = -1;
    let oldBodyLen = 0;

    let i = 0;
    while (i < lines.length) {
        const line = lines[i];

        if (!line.startsWith("--partition")) { i++; continue; }

        const parts = line.split(" ");
        const num   = Number(parts[1]);
        const len   = isNaN(Number(parts[2])) ? 0 : Number(parts[2]);

        if (num === partition) {
            headerIdx  = i;
            bodyStart  = i + 1;
            oldBodyLen = len;
            break;
        }


        i += 1 + len;
    }

    if (headerIdx === -1) throw new Error(`partition ${partition} not found in fs1Text`);

    lines.splice(bodyStart, oldBodyLen, ...prelines);
    lines[headerIdx] = `--partition ${partition} ${prelines.length}`;

    return lines.join("\n");
}


async function multiSave(prelines, partition = window.currentPartition) {
    let newText;
    try {
        newText = applyPartitionLines(window.fs1Text, prelines, partition);
    } catch (e) {
        console.error("[multiSave] text surgery failed:", e);
        return;
    }

    window.fs1Text = newText;

    try {
        await _flushToDisk(newText);
        console.log(`[multiSave] partition ${partition} saved (${prelines.length} lines)`);
    } catch (e) {
        console.error("[multiSave] disk write failed:", e);
    }
}


function buildFS1(fs1) {
    if (!fs1 || typeof fs1 !== "object") return undefined;

    const folders = Array.isArray(fs1.folders)                        ? fs1.folders : [];
    const files   = fs1.files && typeof fs1.files === "object"        ? fs1.files   : {};
    const meta    = fs1.meta  && typeof fs1.meta  === "object"        ? fs1.meta    : {};

    const lines = ["fs1", "--folders", ...folders, "--files"];

    for (const path of Object.keys(files)) {
        const raw = files[path];
        const content = (
            typeof raw === "string"           ? raw :
            raw === undefined || raw === null ? ""  :
            JSON.stringify(raw)
        ).split("\n");

        lines.push(path, String(content.length), ...content);
    }

    lines.push("--meta");

    for (const path of Object.keys(meta)) {
        const m = meta[path];
        if (!m || typeof m !== "object") continue;
        const keys = Object.keys(m);
        lines.push(path, String(keys.length));
        for (const k of keys) lines.push(`${k}=${m[k]}`);
    }

    lines.push("--end");
    return lines;
}


function buildMountFS(mountPath) {
    const fs = window.fs;
    if (!fs || !window.fsmounts?.[mountPath]) return null;

    const out = { folders: [], files: {}, meta: {} };
    const isInMount = (p) => p === mountPath || p.startsWith(mountPath + "/");
    const strip     = (p) => p === mountPath ? "/" : p.slice(mountPath.length);

    for (const folder of (fs.folders ?? [])) {
        if (!isInMount(folder)) continue;
        const s = strip(folder);
        if (s !== "/") out.folders.push(s);
    }
    for (const path of Object.keys(fs.files ?? {})) {
        if (isInMount(path)) out.files[strip(path)] = fs.files[path];
    }
    for (const path of Object.keys(fs.meta ?? {})) {
        if (isInMount(path)) out.meta[strip(path)] = fs.meta[path];
    }

    return out;
}


async function saveFS1() {
    if (!fs1FileHandle) return;

    if (saveLock) { savePending = true; return; }

    if (saveTimeout) clearTimeout(saveTimeout);

    saveTimeout = setTimeout(async () => {
        saveTimeout = null;
        saveLock    = true;
        savePending = false;

        try {
            await _doSave();
        } catch (e) {
            console.error("[saveFS1] unexpected error:", e);
        } finally {
            saveLock = false;
            if (savePending) {
                savePending = false;
                await saveFS1();
            }
        }
    }, 300);
}

async function _doSave() {
    const fs = window.fs;
    if (!fs || typeof fs !== "object") {
        console.warn("[saveFS1] window.fs is empty – nothing to save");
        return;
    }

    const fsmounts = window.fsmounts ?? {};

    const isMountedPath = (path) =>
        Object.keys(fsmounts).some(k =>
            path !== k && path.startsWith(k + "/")
        );

    const rootLines = ["fs1", "--folders"];

    for (const folder of (fs.folders ?? [])) {
        if (!isMountedPath(folder)) rootLines.push(folder);
    }

    rootLines.push("--files");

    for (const path of Object.keys(fs.files ?? {})) {
        if (isMountedPath(path)) continue;
        const raw = fs.files[path];
        const content = (
            typeof raw === "string" ? raw :
            raw == null             ? ""  :
            JSON.stringify(raw)
        ).split("\n");
        rootLines.push(path, String(content.length), ...content);
    }

    rootLines.push("--meta");

    for (const path of Object.keys(fs.meta ?? {})) {
        if (isMountedPath(path)) continue;
        const m    = fs.meta[path];
        const keys = m && typeof m === "object" ? Object.keys(m) : [];
        rootLines.push(path, String(keys.length));
        for (const k of keys) rootLines.push(`${k}=${m[k]}`);
    }

    rootLines.push("--end");



    let combinedText = window.fs1Text;

    try {
        combinedText = applyPartitionLines(combinedText, rootLines, window.currentPartition);
    } catch (e) {
        console.error("[saveFS1] failed to patch root partition:", e);
        return;
    }

    for (const mountPath of Object.keys(fsmounts)) {
        const mount = fsmounts[mountPath];
        if (!mount || typeof mount.partition !== "number") {
            console.warn("[saveFS1] skipping malformed mount at", mountPath);
            continue;
        }

        let fsObj, mountLines;
        try {
            fsObj      = buildMountFS(mountPath);
            mountLines = fsObj ? buildFS1(fsObj) : null;
        } catch (e) {
            console.error("[saveFS1] failed to build mount", mountPath, e);
            continue;
        }

        if (!mountLines) {
            console.warn("[saveFS1] no lines for mount", mountPath, "– skipping");
            continue;
        }

        try {
            combinedText = applyPartitionLines(combinedText, mountLines, mount.partition);
        } catch (e) {
            console.error("[saveFS1] failed to patch mount", mountPath, e);
            continue;
        }
    }


    window.fs1Text = combinedText;

    try {
        await _flushToDisk(combinedText);
        console.log("[saveFS1] saved", Object.keys(fsmounts).length + 1, "partition(s)");
    } catch (e) {
        console.error("[saveFS1] disk write failed:", e);
    }
}
async function runFile(path) {
    const code = fs.files[path];
    if (!code) {
        log("kernel", "FILE NOT FOUND", true);
        write("kernel: File not found: " + path + "\n");
        return true;
    }

    try {
        active.push(path);
        window.shell.lastStatus = await new Function("__scriptPath",`return (async ()=>{ ${code}\n})();`)(path);
        if (window.shell.lastStatus == undefined) window.shell.lastStatus = 0;
        const index = active.indexOf(path);

        if (index !== -1) {
            active.splice(index, 1);
        }
        return false
    } catch (e) {
        log("kernel", "Error: " + e.message, true);
        write("kernel: " + e.message + "\n");
        window.shell.lastStatus = 1;
        return true
    }
}


async function requestSuperuserPassword(callback) {
    window.shell.inputMode = "password";

    const textColor = window.shell.theme?.[0] || "white";
    const bgColor = window.shell.theme?.[1] || "black";
    const fontSize = window.shell.theme?.[3] || "14px";
    const fontFamily = getComputedStyle(document.body).fontFamily;
    const promptSpan = document.createElement("span");
    promptSpan.textContent = `[sudo] password for ${window.shell.userName}: `;
    promptSpan.style.color = textColor;
    promptSpan.style.backgroundColor = bgColor;
    promptSpan.style.fontSize = fontSize;
    promptSpan.style.fontFamily = fontFamily;

    screen.appendChild(promptSpan);

    let buffer = "";

    const handler = async e => {
        if (e.key === "Backspace") {
            if (buffer.length > 0) {
                buffer = buffer.slice(0, -1);
            }
            e.preventDefault();
            return;
        }

        if (e.key === "Enter") {
            newline();
            document.removeEventListener("keydown", handler);
            callback(buffer);
            window.shell.inputMode = "command";
            return;
        }

        if (e.key.length === 1) {
            buffer += e.key;
        }
    };

    document.addEventListener("keydown", handler);
}


async function powerwashAndRestore(raw) {
    const fsObj = window.fs;
    fsObj.folders.length = 0;
    fsObj.files = {};
    fsObj.meta = {};
    const newFS = parseFS1(raw);
    fsObj.folders.push(...newFS.folders);
    fsObj.files = newFS.files;
    fsObj.meta = newFS.meta;
    await saveFS1();
}
clear();
if (window.fs.files["/etc/default/lake"]) {
    if (window.fs.files["/etc/default/lake"].trim().split("=")[1] == "false") {
        write("Browser Linux (c) 2026");
        window.writebackup = write;
        write = (t,c,b,s) => {};
    }
}
write("[    0.25326] hash validated [0x00000000]\n", "gray");
await wait(50);
window.write = write;
write("[    0.25326] write validated [0x00000000]\n", "gray");
await wait(50);
write("[    0.25326] hash validated [0x00000000]\n", "gray");
window.clear = clear;
write("[    0.25326] clear validated [0x00000000]\n", "gray");
await wait(25);
write("[    0.25326] hash validated [0x00000000]\n", "gray");
await wait(50);
window.newline = newline;
write("[    0.25326] newline validated [0x00000000]\n", "gray");
await wait(100);
write("[    0.25326] hash validated [0x00000000]\n", "gray");
await wait(100);
window.fs = fs;
write("[    0.25326] fs validated [0x00000000]\n", "gray");
await wait(25);
write("[    0.25326] hash validated [0x00000000]\n", "gray");
window.runFile = runFile;
write("[    0.25326] runFile validated [0x00000000]\n", "gray");
await wait(50);
write("[    0.25326] hash validated [0x00000000]\n", "gray");
window.wait = wait;
write("[    0.25326] wait validated [0x00000000]\n", "gray");
await wait(25);
write("[    0.25326] hash validated [0x00000000]\n", "gray");
window.saveFS1 = saveFS1;
write("[    0.25326] saveFS1 validated [0x00000000]\n", "gray");
await wait(100);
write("[    0.25326] hash validated [0x00000000]\n", "gray");
window.log = log;
write("[    0.25326] log validated [0x00000000]\n", "gray");
await wait(50);
write("[    0.25326] hash validated [0x00000000]\n", "gray");
await wait(50);
window.requestSuperuserPassword = requestSuperuserPassword;
write("[    0.25326] password validated [0x00000000]\n", "gray");
write("[    0.25326] hash validated [0x00000000]\n", "gray");
await wait(25);
window.kernelPanic = kernelPanic;
write("[    0.25326] kernelPanic validated [0x00000000]\n", "gray");
await wait(100);
write("[    0.25326] hash validated [0x00000000]\n", "gray");
await wait(50);
window.scrollToBottom = scrollToBottom;
write("[    0.25326] scroll validated [0x00000000]\n", "gray");
write("[    0.25326] hash validated [0x00000000]\n", "gray");
await wait(50);
window.active = active;
write("[    0.25326] active validated [0x00000000]\n", "gray");
await wait(25);
write("[    0.25326] hash validated [0x00000000]\n", "gray");
window.shell = {};
write("[    0.25326] shell validated [0x00000000]\n", "gray");
await wait(25);
write("[    0.25326] hash validated [0x00000000]\n", "gray");
await wait(100);

setInterval(() => {
    const elapsed = Date.now() - startTime;
    window.uptime = formatTime(elapsed);
}, 1000);
write("[    0.25326] hash validated [0x00000000]\n", "gray");
await wait(50);
write("*************************************\n", "gray");
write("* 0.25326              0x00000000   *\n", "gray");
write("*************************************\n", "gray");
newline();
newline();
await wait(25);
write("*************************************\n", "gray");
write("* 0.25326              0x00000000   *\n", "gray");
write("*************************************\n", "gray");
newline();
newline();
await wait(25);
write("*************************************\n", "gray");
write("* 0.25326              0x00000000   *\n", "gray");
write("*************************************\n", "gray");
newline();
newline();
await wait(25);
write("*************************************\n", "gray");
write("* 0.25326              0x00000000   *\n", "gray");
write("*************************************\n", "gray");
newline();
newline();
await wait(25);
write("*************************************\n", "gray");
write("* 0.25326              0x00000000   *\n", "gray");
write("*************************************\n", "gray");
newline();
newline();
await wait(25);
write("*************************************\n", "gray");
write("* 0.25326              0x00000000   *\n", "gray");
write("*************************************\n", "gray");
newline();
newline();
await wait(25);
write("*************************************\n", "gray");
write("* 0.25326              0x00000000   *\n", "gray");
write("*************************************\n", "gray");
newline();
newline();
await wait(25);
write("*************************************\n", "gray");
write("* 0.25326              0x00000000   *\n", "gray");
write("*************************************\n", "gray");
newline();
newline();
await wait(25);
write("[*] Buffer output=none\n", "gray");
write("[*] systemd=queue\n", "gray");
write("[*] Active dump\n", "gray");
runFile("/etc/systemd/system/init.js");
write("[*] systemd=active\n", "gray");
write("[    0.25326] hash validated [0x00000000]\n", "gray");
