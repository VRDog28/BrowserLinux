const SRC = "/etc/default/wave";
const MOUNT = "/boot";
const OUT_DIR = "/boot/EFI";
const OUT = "/boot/EFI/wave.cfg";

if (shell.args && (shell.args.includes("-h") || shell.args.includes("--help"))) {
    write("Usage: wave-makecfg\n");
    return 0;
}

function effectiveWritePermission(folderPath) {
    let perm = 0, cur = "";
    for (const part of folderPath.split("/").filter(Boolean)) {
        cur += "/" + part;
        if (fs.meta[cur] && fs.meta[cur].writepermission !== undefined) {
            perm = parseInt(fs.meta[cur].writepermission);
        }
    }
    return perm;
}

if (!fs.files[SRC]) {
    write("wave-makecfg: " + SRC + ": No such file\n");
    return 1;
}
if (!window.fsmounts || !window.fsmounts[MOUNT] || window.fsmounts[MOUNT].partition === undefined) {
    write("wave-makecfg: boot partition is not mounted (run: mnt /boot 0)\n");
    return 1;
}
if (!fs.folders.includes(OUT_DIR)) {
    write("wave-makecfg: " + OUT_DIR + ": No such directory (is partition " + window.fsmounts[MOUNT].partition + " a boot partition?)\n");
    return 1;
}
if (shell.userPermission < effectiveWritePermission(OUT_DIR) && shell.userPermission !== 4) {
    write("wave-makecfg: cannot write to '" + OUT_DIR + "': Permission denied\n");
    return 1;
}

const defaults = {
    WAVE_DEFAULT: 0,
    WAVE_TIMEOUT: -1,
    WAVE_EFI_DETECTION: true,
    WAVE_EFI_EXCLUDE: [],
    WAVE_EFI_INCLUDE: [],
    WAVE_NAMES: true
};
const types = {
    WAVE_DEFAULT: "int", WAVE_TIMEOUT: "int", WAVE_EFI_DETECTION: "bool",
    WAVE_EFI_EXCLUDE: "list", WAVE_EFI_INCLUDE: "list", WAVE_NAMES: "bool"
};
const conf = Object.assign({}, defaults);
const warnings = [];

const lines = fs.files[SRC].split("\n");
for (let n = 0; n < lines.length; n++) {
    const line = lines[n].trim();
    if (line === "" || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq < 1) {
        write("wave-makecfg: " + SRC + ":" + (n + 1) + ": expected KEY=value\n");
        return 1;
    }
    const key = line.slice(0, eq).trim();
    const raw = line.slice(eq + 1).trim();
    if (!(key in types)) {
        warnings.push(SRC + ":" + (n + 1) + ": unknown option " + key + " (ignored)");
        continue;
    }
    let value;
    if (types[key] === "int") {
        if (!/^-?\d+$/.test(raw)) {
            write("wave-makecfg: " + SRC + ":" + (n + 1) + ": " + key + " must be a whole number\n");
            return 1;
        }
        value = parseInt(raw, 10);
        if (key === "WAVE_DEFAULT" && value < 0) {
            write("wave-makecfg: " + SRC + ":" + (n + 1) + ": WAVE_DEFAULT must be 0 or higher\n");
            return 1;
        }
    } else if (types[key] === "bool") {
        if (raw !== "true" && raw !== "false") {
            write("wave-makecfg: " + SRC + ":" + (n + 1) + ": " + key + " must be true or false\n");
            return 1;
        }
        value = raw === "true";
    } else {
        const m = raw.match(/^\[(.*)\]$/);
        if (!m) {
            write("wave-makecfg: " + SRC + ":" + (n + 1) + ": " + key + " must look like [a, b]\n");
            return 1;
        }
        value = m[1].split(",").map(s => s.trim().replace(/^["']|["']$/g, "")).filter(s => s.length > 0);
        if (key === "WAVE_EFI_INCLUDE" && value.some(p => !p.startsWith("/"))) {
            write("wave-makecfg: " + SRC + ":" + (n + 1) + ": WAVE_EFI_INCLUDE entries must be full paths like /EFI/os.efi\n");
            return 1;
        }
    }
    conf[key] = value;
}


const bootFiles = Object.keys(fs.files)
    .filter(p => p.startsWith(MOUNT + "/"))
    .map(p => p.slice(MOUNT.length));
for (const p of conf.WAVE_EFI_INCLUDE) {
    if (!bootFiles.includes(p)) warnings.push("WAVE_EFI_INCLUDE: " + p + " not found on the boot partition (skipped at boot)");
}

const out = [
    "DEFAULT=" + conf.WAVE_DEFAULT,
    "TIMEOUT=" + conf.WAVE_TIMEOUT,
    "EFI_DETECTION=" + conf.WAVE_EFI_DETECTION,
    "EFI_EXCLUDE=[" + conf.WAVE_EFI_EXCLUDE.join(",") + "]",
    "EFI_INCLUDE=[" + conf.WAVE_EFI_INCLUDE.join(",") + "]",
    "NAMES=" + conf.WAVE_NAMES
].join("\n");


if (fs.files[OUT] !== out) {
    fs.files[OUT] = out;
    if (typeof saveFS1 === "function") await saveFS1();
}

if (conf.WAVE_EFI_DETECTION) {
    const found = bootFiles.filter(p => p.startsWith("/EFI/") && p.toLowerCase().endsWith(".efi") && p !== "/EFI/wave.efi");
    for (const p of found.sort()) write("Found EFI image: " + p + "\n");
}
for (const w of warnings) write("Warning: " + w + "\n");
write("done\n");
return 0;
