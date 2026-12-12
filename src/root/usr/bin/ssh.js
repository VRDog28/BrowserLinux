if (!shell.args || shell.args.length === 0) {
    write(`ssh: Invalid arguments\n`);
    return 1;
}


let host = shell.args[0];
if (localStorage.getItem(host + ':22') == null) {
    write(`ssh: Unknown host '${host}'\n`)
    return 1;
}
function waitForStorage() {
    return new Promise(resolve => {
        const done = () => {
            window.removeEventListener("storage", done);
            clearTimeout(timer);
            resolve();
        };
        const timer = setTimeout(done, 2000);
        window.addEventListener("storage", done);
    });
}
window.shell.inputMode = "ssh"
async function readInput(promptText = "") {
    return new Promise(resolve => {
        let inputBuffer = "";

        function render() {
            let text = "";
            for (char of inputBuffer) text += "*";

            currentLine.textContent = promptText + text;
            currentLine.style.color = window.shell.theme?.[0] || "white";
            currentLine.style.backgroundColor = window.shell.theme?.[1] || "black";
            currentLine.style.fontSize = window.shell.theme?.[3] || "14px";
            currentLine.style.fontFamily = getComputedStyle(document.body).fontFamily;
        }

        function onKey(e) {
            if (e.ctrlKey || e.metaKey || e.altKey) return;

            if (e.key === "Enter") {
                window.removeEventListener("keydown", onKey);
                resolve(inputBuffer);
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

        let currentLine = document.createElement("div");
        screen.appendChild(currentLine);

        render();

        setTimeout(() => {
            window.addEventListener("keydown", onKey);
        }, 0);
    });
}
async function readInputCWD(promptText = "") {
    return new Promise(resolve => {
        let inputBuffer = "";

        function render() {
            currentLine.textContent = promptText + inputBuffer;
            currentLine.style.color = window.shell.theme?.[0] || "white";
            currentLine.style.backgroundColor = window.shell.theme?.[1] || "black";
            currentLine.style.fontSize = window.shell.theme?.[3] || "14px";
            currentLine.style.fontFamily = getComputedStyle(document.body).fontFamily;
        }

        function onKey(e) {
            if (e.ctrlKey || e.metaKey || e.altKey) return;

            if (e.key === "Enter") {
                window.removeEventListener("keydown", onKey);
                resolve(inputBuffer);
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

        let currentLine = document.createElement("div");
        screen.appendChild(currentLine);

        render();

        setTimeout(() => {
            window.addEventListener("keydown", onKey);
        }, 0);
    });
}
let pass = await readInput(`${host}'s password: `);
localStorage.setItem('127.0.0.1', '');
localStorage.setItem(host + ':22', `connect 127.0.0.1 ${pass}`);
write("ssh: Attempting to connect\n");
await wait (3000);
let respone = localStorage.getItem("127.0.0.1")
if (!respone.startsWith('connected')) {
    if (respone == 'invalid') {
        write(`ssh: Invalid password for ${host}\n`);
    } else {
        write(`ssh: Connection timed out for ${host}\n`);
    }
    window.shell.inputMode = "command";
    return 1;
}
write(`ssh: Connected to ${host}\n\n`);
let localcwd = respone.split(" ")[1]
let cmd
let match
localStorage.setItem('127.0.0.1', '');
while (true) {
    await wait(100);
    localStorage.setItem('127.0.0.1', '');
    cmd = await readInputCWD(host + ":" + localcwd + "$ ");
    if (localStorage.getItem(host + ':22') == null) {
        write("ssh: host disconnected\n");
        localStorage.removeItem("127.0.0.1");
        break;
    }
    if (cmd == "exit") {
        localStorage.setItem(host + ':22', `disconnect`);
        localStorage.removeItem("127.0.0.1");
        break;
    }
    if (cmd == "clear") {
        clear();
        continue;
    }
    localStorage.setItem(host + ':22', `command 127.0.0.1 ${cmd}`);
    while (true) {
        if (localStorage.getItem('127.0.0.1').startsWith("cwd")) break;
        await waitForStorage();
        if (localStorage.getItem(host + ':22') == null) {
            write("ssh: host disconnected\n");
            localStorage.removeItem("127.0.0.1");
            break;
        }
    }
    if (localStorage.getItem(host + ':22') == null) {
        localStorage.removeItem("127.0.0.1");
        break;
    }
    match = localStorage.getItem('127.0.0.1').match(/^cwd\s+(\S+)\s+write\s+(.*)$/s);
    if (match) {
        localcwd = match[1];
        write(match[2]);
    }
}
window.shell.inputMode = "command";