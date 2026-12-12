if (!shell.args || shell.args.length < 2) {
    write("unzip: missing operand(s)\n");
    return 1;
}

let file = shell.args[1];
let outputname = shell.args[0];

let path;
let base = file.startsWith("/") ? file : (shell.cwd === "/" ? "" : shell.cwd) + "/" + file;
path = "/" + base.split("/").filter(Boolean).reduce((a, p) => p === ".." ? (a.pop(), a) : p === "." ? a : (a.push(p), a), []).join("/");

if (fs.folders.includes(path)) {
    write(`unzip: unzip only supports files\n`);
    return 1;
}
if (!fs.files.hasOwnProperty(path)) {
    write(`unzip: cannot compress file '${path}': No such file\n`);
    return 1;
}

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

if (shell.userPermission < getEffectiveReadPermission(path)) {
    write(`unzip: cannot compress file '${path}': Permission denied\n`);
    return 1;
}

let path2;
let base2 = outputname.startsWith("/") ? outputname : (shell.cwd === "/" ? "" : shell.cwd) + "/" + outputname;
path2 = "/" + base2.split("/").filter(Boolean).reduce((a, p) => p === ".." ? (a.pop(), a) : p === "." ? a : (a.push(p), a), []).join("/");

const parts = path2.split("/");
parts.pop();

const folderPath = parts.join("/") || "/";

if (folderPath !== "/" && !fs.folders.includes(folderPath)) {
    write(`unzip: cannot save '${path2}': No such file or directory\n`);
    return 1;
}

if (shell.userPermission < getEffectiveWritePermission(folderPath)) {
    write(`zip: cannot save '${path2}': Permission denied\n`);
    return 1;
}

function rleDecompress(str) {
  let result = "";
  let i = 0;

  while (i < str.length) {
    if (str[i] === "#") {

      if (str[i + 1] === "#") {
        result += "#";
        i += 2;
        continue;
      }


      let j = i + 1;
      while (j < str.length && str[j] >= "0" && str[j] <= "9") {
        j++;
      }

      const countStr = str.slice(i + 1, j);
      if (countStr.length > 0 && j < str.length) {
        const count = Number(countStr);
        const char = str[j];
        result += char.repeat(count);
        i = j + 1;
        continue;
      }
    }


    result += str[i];
    i++;
  }

  return result;
}

let filelines = fs.files[path].split("\n");

let newlines = [];

for (let line of filelines) {
    newlines.push(rleDecompress(line));
}


let newfile = newlines.join("\n");
fs.files[path2] = newfile;
await saveFS1();