if (!shell.args || shell.args.length == 0) {
    write("view: missing operand\n");
    return 1;
}

let file = shell.args[0];

let path;
let base = file.startsWith("/") ? file : (shell.cwd === "/" ? "" : shell.cwd) + "/" + file;
path = "/" + base.split("/").filter(Boolean).reduce((a, p) => p === ".." ? (a.pop(), a) : p === "." ? a : (a.push(p), a), []).join("/");

if (!fs.files.hasOwnProperty(path)) {
    write(`view: cannot view file '${path}': No such file\n`);
    return 1;
}

function getEffectiveReadPermission(folderPath) {
    const parts = folderPath.split("/").filter(Boolean);
    let currentPath = "/";
    let permission = 0;

    for (const part of parts) {
        currentPath = currentPath === "/" ? "/" + part : currentPath + "/" + part;
        if (fs.meta[currentPath] && fs.meta[currentPath].readpermission !== undefined) {
            permission = parseInt(fs.meta[currentPath].readpermission);
        }
    }
    return permission;
}

if (shell.userPermission < getEffectiveReadPermission(path)) {
    write(`view: cannot view file '${path}': Permission denied\n`);
    return 1;
}

let viewing = true;

function handleKeydown(e) {
    if (e.ctrlKey && e.key.toLowerCase() === "c") {
        viewing = false;
        if (window.sap.playing) window.sap.stop = true;
        document.removeEventListener("keydown", handleKeydown);
    }
}
document.addEventListener("keydown", handleKeydown);


const alphabetColors = {
  a: "rgb(0,0,0)",       // black
  b: "rgb(255,255,255)", // white
  c: "rgb(64,64,64)",    // dark gray
  d: "rgb(128,128,128)", // medium gray
  e: "rgb(192,192,192)", // light gray
  f: "rgb(255,0,0)",     // red
  g: "rgb(139,0,0)",     // dark red
  h: "rgb(255,127,80)",  // coral
  i: "rgb(255,165,0)",   // orange
  j: "rgb(139,69,19)",   // brown
  k: "rgb(210,180,140)", // tan
  l: "rgb(255,255,0)",   // yellow
  m: "rgb(255,215,0)",   // gold
  n: "rgb(154,205,50)",  // yellow-green
  o: "rgb(0,128,0)",     // green
  p: "rgb(0,255,127)",   // spring green
  q: "rgb(0,128,128)",   // teal
  r: "rgb(0,255,255)",   // cyan
  s: "rgb(70,130,180)",  // steel blue
  t: "rgb(0,0,255)",     // blue
  u: "rgb(0,0,128)",     // navy
  v: "rgb(75,0,130)",    // indigo
  w: "rgb(128,0,128)",   // purple
  x: "rgb(238,130,238)", // violet
  y: "rgb(255,20,147)",  // hot pink
  z: "rgb(255,182,193)"  // light pink
};

function makeScreen(sizex, sizey) {
    const pal = {};
    for (const k in alphabetColors) pal[k] = alphabetColors[k].match(/\d+/g).map(Number);
    const fallbackColor = [204, 204, 204]; 
    const cv = document.createElement("canvas");
    cv.width = sizex;
    cv.height = sizey;
    const ctx = cv.getContext("2d");
    if (!ctx) throw new Error("no 2d canvas");

    const scale = Math.min(window.innerWidth / sizex, window.innerHeight / (sizey * 2));
    cv.style.cssText = `width:${sizex * scale}px;height:${sizey * 2 * scale}px;image-rendering:pixelated`;
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:#000;display:flex;align-items:center;justify-content:center;pointer-events:none";
    box.appendChild(cv);
    document.body.appendChild(box);
    const img = ctx.createImageData(sizex, sizey);
    return {
        draw(frame) {
            const d = img.data;
            for (let p = 0, n = sizex * sizey; p < n; p++) {
                const c = pal[frame[p]] || fallbackColor;
                d[p * 4] = c[0];
                d[p * 4 + 1] = c[1];
                d[p * 4 + 2] = c[2];
                d[p * 4 + 3] = 255;
            }
            ctx.putImageData(img, 0, 0);
        },
        remove() { box.remove(); }
    };
}

let filecontent = fs.files[path];
let filelines = filecontent.split("\n");
shell.inputMode = "view";

if (filelines[0].split(" ")[0] == "MP4") {
    let cutindex = filelines.indexOf('AUDIO');

    let audiolines = cutindex === -1 ? [] : filelines.slice(cutindex + 1);
    filelines = cutindex === -1 ? filelines : filelines.slice(0, cutindex);

    let size = filelines[0].split(" ")[1];
    let sizex = size.split("x")[0];
    let sizey = size.split("x")[1];
    let mbf  = filelines[0].split(" ")[2];
    let frames = filelines.slice(1);
    let num
    let imagecontentnum
    let delay = Number(mbf) || 250;
    const MIN_IDLE = Math.min(30, delay / 2);
    let screen = null;
    try { screen = makeScreen(sizex, sizey); } catch (e) { screen = null; }
    let start = performance.now(), shown = 0;
    const nextWait = () => Math.max(MIN_IDLE, start + shown * delay - performance.now());
    window.sap.playsap("", false, audiolines);
    for (let frame of frames) {

        if (shown++ < Math.floor((performance.now() - start) / delay)) continue;
        if (screen) {
            if (!viewing) break;
            screen.draw(frame);
            await wait(nextWait());
            continue;
        }
        clear();
        if (!viewing) break;
        num = 0;
        imagecontentnum = frame.split("");
        for (let i = 0; i < sizey; i++) {
            for (let z = 0; z < sizex;) {

                let run = 1;
                while (z + run < sizex && imagecontentnum[num + run] === imagecontentnum[num]) run++;
                write("#".repeat(run), alphabetColors[imagecontentnum[num]]);
                num += run;
                z += run;
            }

            write("\n");

            if (i % 10 === 9) await new Promise(r => setTimeout(r, 0));
        }
        await wait(nextWait());
    }
    if (screen) screen.remove();
    document.removeEventListener("keydown", handleKeydown);
    if (window.sap.playing) window.sap.stop = true;
    shell.inputMode = "command";
    clear();
    return;
}
let size = filelines[0].split(" ")[1];
let sizex = size.split("x")[0];
let sizey = size.split("x")[1];
let imagecontent = filelines[1];
let imagecontentnum = imagecontent.split("");


console.log(filelines[0])
console.log(size);



let num = 0;
for (let i = 0; i < sizey; i++) {
    for (let z = 0; z < sizex; z++) {
        write("#", alphabetColors[imagecontentnum[num]]);
        num++;
    }
    await wait(1);
    write("\n");
}
document.removeEventListener("keydown", handleKeydown);
shell.inputMode = "command";