if (!shell.args || shell.args < 2) {
    write("ffmpeg: missing operand(s)\n");
    return 1;
}

let options = [];
let values = [];

function detectargs() {
    let newArgs = [];

    for (let i = 0; i < shell.args.length; i++) {
        let item = shell.args[i];

        if (item.startsWith("-") && item.length > 1) {
            let key = item.slice(1);
            let next = shell.args[i + 1];

            if (next && !next.startsWith("-")) {
                values.push(item, next);
                newArgs.push(next);

                i++;
            } else {
                values.push(item);
            }
            options.push(...key.split(""));
        } else {
            newArgs.push(item);
        }
    }
    shell.args = newArgs;
}
detectargs();


let inputcount = values.filter(v => v === "-i").length;
let inputs = [];
let path
let base
let file
let quit

function getEffectiveReadPermission(folderPath) {
    const parts = folderPath.split("/").filter(Boolean);
    let currentPath = "/";
    let readPerm = 0;

    for (const part of parts) {
        currentPath = currentPath === "/" ? "/" + part : currentPath + "/" + part;
        if (fs.meta[currentPath] && fs.meta[currentPath].readpermission !== undefined) {
            readPerm = parseInt(fs.meta[currentPath].readpermission);
        }
    }
    return readPerm;
}

for (let i = 0; i < values.length - 1; i++) {
    if (values[i] === "-i") {
        file = values[i + 1]
        base = file.startsWith("/") ? file : (shell.cwd === "/" ? "" : shell.cwd) + "/" + file;
        path = "/" + base.split("/").filter(Boolean).reduce((a, p) => p === ".." ? (a.pop(), a) : p === "." ? a : (a.push(p), a), []).join("/");
        if (!fs.files.hasOwnProperty(path)) {
            write(`ffmpeg: cannot parse '${path}': No such file\n`);
            quit = true
        }
        if (shell.userPermission < getEffectiveReadPermission(path)) {
            write(`ffmpeg: cannot read '${path}': Permission denied\n`);
            quit = true
        }
        inputs.push(file);
    }
}
if (quit) return 1;
let mode
if (inputcount == 1) {
    mode = "convert";
} else if (inputcount == 2) {
    mode = "merge";
} else if (inputcount == 0) {
    write("ffmpeg: no inputs\n");
} else if (inputcount > 2) {
    write(`ffmpeg: cannot merge ${inputcount} inputs\n`);
}
let output = shell.args[shell.args.length - 1];

function resolvePath(name) {
    let b = name.startsWith("/") ? name : (shell.cwd === "/" ? "" : shell.cwd) + "/" + name;
    return "/" + b.split("/").filter(Boolean).reduce((a, p) => p === ".." ? (a.pop(), a) : p === "." ? a : (a.push(p), a), []).join("/");
}

function getEffectiveWritePermission(folderPath) {
    const parts = folderPath.split("/").filter(Boolean);
    let currentPath = "/";
    let writePerm = 0;

    for (const part of parts) {
        currentPath = currentPath === "/" ? "/" + part : currentPath + "/" + part;
        if (fs.meta[currentPath] && fs.meta[currentPath].writepermission !== undefined) {
            writePerm = parseInt(fs.meta[currentPath].writepermission);
        }
    }
    return writePerm;
}


function readMedia(name) {
    const raw = fs.files[resolvePath(name)];
    const text = typeof raw === "string" ? raw : (raw && raw.content) || "";
    const lines = text.replace(/\r\n?/g, "\n").split("\n");
    while (lines.length && lines[lines.length - 1].trim() === "") lines.pop();
    const header = (lines[0] || "").trim().split(/\s+/);
    return { name, type: header[0].toLowerCase(), header, lines };
}


function splitMp4(m) {
    const idx = m.lines.findIndex((l, i) => i > 0 && l.trim().toUpperCase() === "AUDIO");
    if (idx === -1) return { video: m.lines, audio: null };
    return { video: m.lines.slice(0, idx), audio: m.lines.slice(idx + 1) };
}

async function saveOutput(name, text) {
    const outPath = resolvePath(name);
    if (shell.userPermission < getEffectiveWritePermission(outPath)) {
        write(`ffmpeg: cannot write to '${outPath}': Permission denied\n`);
        return false;
    }
    if (fs.files.hasOwnProperty(outPath) && !values.includes("-y")) {
        write(`ffmpeg: '${outPath}' already exists, not overwriting (use -y to overwrite)\n`);
        return false;
    }
    fs.files[outPath] = text;
    if (typeof saveFS1 === "function") await saveFS1();
    return true;
}


if (!mode) return 1;

if (inputs.length < inputcount) {
    write("ffmpeg: -i: missing input file\n");
    return 1;
}

if (inputs.some(f => resolvePath(f) === resolvePath(output))) {
    write(`ffmpeg: output '${output}' is the same as an input, did you forget the output file?\n`);
    return 1;
}

const media = inputs.map(readMedia);
for (const m of media) {
    if (m.type !== "mp4" && m.type !== "mp3") {
        write(`ffmpeg: '${m.name}': Invalid data found when processing input\n`);
        return 1;
    }
}

const outBase = output.split("/").pop();
const outExt = outBase.includes(".") ? outBase.split(".").pop().toLowerCase() : "";


if (mode == "convert") {
    const src = media[0];

    if (src.type === "mp3") {
        write("ffmpeg: converting from mp3 is not supported yet\n");
        return 1;
    }
    if (outExt && outExt !== "mp3") {
        write(`ffmpeg: unsupported conversion: mp4 -> ${outExt}\n`);
        return 1;
    }

    const { audio } = splitMp4(src);
    if (!audio || audio.length === 0) {
        write(`ffmpeg: '${src.name}': no audio stream to extract\n`);
        return 1;
    }


    const freq = audio[0].trim().replace(/^mp3\s*/i, "") || "440";
    const text = ["MP3 " + freq, ...audio.slice(1)].join("\n");
    if (!(await saveOutput(output, text))) return 1;

    write(`Output #0, mp3, to '${output}' (${audio.length - 1} notes)\n`);
}


else if (mode == "merge") {
    const vid = media.find(m => m.type === "mp4");
    const aud = media.find(m => m.type === "mp3");

    if (!vid || !aud) {
        write("ffmpeg: merging needs one mp4 and one mp3 input\n");
        return 1;
    }
    if (outExt && outExt !== "mp4") {
        write(`ffmpeg: unsupported merge output: ${outExt} (use mp4)\n`);
        return 1;
    }

    const { video, audio: oldAudio } = splitMp4(vid);
    if (oldAudio && oldAudio.length > 0) {
        write(`ffmpeg: '${vid.name}' already has audio, replacing it\n`);
    }

    const freq = aud.header.slice(1).join(" ") || "440";
    const notes = aud.lines.slice(1);
    const text = [...video, "AUDIO", "MP3 " + freq, ...notes].join("\n");
    if (!(await saveOutput(output, text))) return 1;

    write(`Output #0, mp4, to '${output}' (${video.length - 1} frames, ${notes.length} notes)\n`);
}
await saveFS1();
return 0;