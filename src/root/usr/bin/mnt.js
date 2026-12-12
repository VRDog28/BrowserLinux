if (shell.args.length < 2) {
    write("mnt: missing operand\n");
    return 1;
}

function getEffectiveWritePermission(folderPath) {
    const parts = folderPath.split("/").filter(Boolean);
    let currentPath = "/";
    let permission = 0;

    for (const part of parts) {
        currentPath = currentPath === "/" ? "/" + part : currentPath + "/" + part;
        if (fs.meta[currentPath] && fs.meta[currentPath].writepermission !== undefined) {
            permission = parseInt(fs.meta[currentPath].writepermission);
        }
    }
    return permission;
}

const directory = shell.args[0];
const partition = shell.args[1];

let path;
let base = directory.startsWith("/")
    ? directory
    : (shell.cwd === "/" ? "" : shell.cwd) + "/" + directory;

path = "/" + base
    .split("/")
    .filter(Boolean)
    .reduce((a, p) =>
        p === ".." ? (a.pop(), a) :
        p === "." ? a :
        (a.push(p), a), [])
    .join("/");

if (!window.fs.folders.includes(path)) {
    write("mnt: No such directory\n");
    return 1;
}

if (shell.userPermission < getEffectiveWritePermission(path)) {
    write(`mnt: cannot create mount '${path}': Permission denied\n`)
    return 1;
}

if (window.fsmounts[path]) {
    write("mnt: Mount already exists\n");
    return 1;
}

if (Object.values(window.fsmounts).some(
    mount => mount.partition === Number(partition)
)) {
    write("mnt: Partition already mounted\n");
    return 1;
}

for (const file in fs.files) {
    if (file === path || file.startsWith(path + "/")) {
        delete fs.files[file];
    }
}


for (const meta in fs.meta) {
    if (meta === path || meta.startsWith(path + "/")) {
        delete fs.meta[meta];
    }
}


fs.folders = fs.folders.filter(folder =>
    folder === path || !folder.startsWith(path + "/")
);

window.fsmounts[path] = {};
window.fsmounts[path]["partition"] = Number(partition);

let parsedPartition = parseFS1(parseHelper(window.fs1Text, partition));
if (!parsedPartition) return;

if (parsedPartition.folders && parsedPartition.folders.length > 0) {
    for (const folder of parsedPartition.folders) {
        if (fs.folders.includes(path + folder)) continue;
        fs.folders.push(path + folder);
    }
}

if (parsedPartition.files && typeof parsedPartition.files === "object") {
    for (const file in parsedPartition.files) {
        fs.files[path + file] = parsedPartition.files[file];
    }
}

if (parsedPartition.meta && typeof parsedPartition.meta === "object") {
    for (const meta in parsedPartition.meta) {
        fs.meta[path + meta] = parsedPartition.meta[meta];
    }
}
