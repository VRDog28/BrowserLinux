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
shell.inputMode = "consploit";
let cmd
while (true) {
    await wait(100);
    cmd = await readInputCWD("consploit > ");
    if (cmd == "exploits") {
        if (!fs.files.hasOwnProperty("/usr/local/consploit/data/exploits")) {
            write("consploit: data file is missing or corrupted\n");
        } else {
            write("\n" + fs.files["/usr/local/consploit/data/exploits"] + "\n\n");
        }
    }
    if (cmd == "payloads") {
        if (!fs.files.hasOwnProperty("/usr/local/consploit/data/payloads")) {
            write("consploit: data file is missing or corrupted\n");
        } else {
            write("\n" + fs.files["/usr/local/consploit/data/payloads"] + "\n\n");
        }
    }
    if (cmd.startsWith("gen")) {
        let args = cmd.split(" ");
        if (args.length < 3) {
            write("consploit: invalid arguments\n");
            continue;
        }
        let target = args[1];
        let language = args[2];
        if (target != "reverse_tcp") {
            write("consploit: unknown exploit\n");
            continue;
        }
        if (language == "js") {
            write("Generating exploit to " + shell.home + "\n");
            if (!fs.folders.includes(shell.home)) {
                write("consploit: invalid home directory\n");
                continue;
            }
            if (!fs.files.hasOwnProperty("/usr/local/consploit/venom.js")) {
                write("consploit: exploit not found\n");
                continue;
            }
            fs.files[shell.home + "/exploit.js"] = fs.files["/usr/local/consploit/venom.js"];
            write("Complete!\n");
            continue;
        }
        if (language == "sh") {
            write("Generating exploit to " + shell.home + "\n");
            if (!fs.folders.includes(shell.home)) {
                write("consploit: invalid home directory\n");
                continue;
            }
            if (!fs.files.hasOwnProperty("/usr/local/consploit/venom.sh")) {
                write("consploit: exploit not found\n");
                continue;
            }
            fs.files[shell.home + "/exploit.sh"] = fs.files["/usr/local/consploit/venom.sh"];
            write("Complete!\n");
            continue;
        }
        write("consploit: invalid language\n");
    }
    if (cmd == "exit") break;
}
shell.inputMode = "command";