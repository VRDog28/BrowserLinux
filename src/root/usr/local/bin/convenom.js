if (!shell.args || shell.args.length < 1) {
    write("convenom: missing operand(s)\n");
    return 1;
}
if (shell.userPermission < 4) {
    write("convenom: permission denied\n");
    return 1;
}
function handleKeydown(e) {
    if (e.ctrlKey && e.key.toLowerCase() === "c") {
        running = false;
        write("Exiting...\n");
        document.removeEventListener("keydown", handleKeydown);
    }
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
function waitForStorage(targetKey = null, timeoutMs = 5000) {
    return new Promise(resolve => {
       
        if (targetKey) {
            const current = localStorage.getItem(targetKey);
            if (current !== null && current !== '') {
                return resolve(current);
            }
        }

        const done = (e) => {
            window.removeEventListener("storage", onEvent);
            clearTimeout(timer);
            if (e) return resolve(e.newValue);
            resolve(targetKey ? localStorage.getItem(targetKey) : null);
        };

        const onEvent = (e) => {
            
            if (!targetKey || e.key === targetKey) {
                done(e);
            }
        };

        const timer = setTimeout(() => done(null), timeoutMs);
        window.addEventListener("storage", onEvent);
    });
}
if (shell.args[0] == "listen") {
    let target
    running = true
    shell.inputMode = "consploit";
    document.addEventListener("keydown", handleKeydown);
    while (true) {
        console.log("created consploit source")
        localStorage.setItem("consploit@127.0.0.1", '');
        while (true) {
            const val = await waitForStorage("consploit@127.0.0.1");
            if (val && val.startsWith("init ")) {
                target = val.split(" ")[1];
                break;
            }
            if (!running) {
                break;
            }
        }
        if (!running) {
            break;
        }
        target = localStorage.getItem("consploit@127.0.0.1").split(" ")[1];
        if (localStorage.getItem(target) == null) {
            write("invalid connection\n");
            localStorage.setItem("consploit@127.0.0.1", '');
            continue;
        }
        localStorage.setItem(target, 'connect');
        break;
    }
    if (!running) {
        shell.inputMode = "command";
        return;
    }
    document.removeEventListener("keydown", handleKeydown);
    write(`convemon: connection initialized: ${target}`)
    localStorage.setItem("consploit@127.0.0.1", '');
    write("\nConsploiter shell running on consploit@127.0.0.1\n\n");
    let cmd
    let output
    let list
    let view
    let sleeping
    function stopsleep() {
        sleeping = false;
    }
    while (true) {
        cmd = await readInputCWD("Consploiter > ");
        if (cmd == "sysinfo") {
            localStorage.setItem(target, 'outputcommand uname -a');
            write(`Sending payload to ${target}\n`);
            await waitForStorage();
            if (localStorage.getItem("consploit@127.0.0.1").startsWith("output")) {
                list = localStorage.getItem("consploit@127.0.0.1").split(" ");
                list.shift();
                output = list.join(" ");
                write(output);
                localStorage.setItem("consploit@127.0.0.1", '');
            }
        }
        if (cmd == "shutdown") {
            localStorage.setItem(target, 'command reboot');
            write(`Sending payload to ${target}\n`);
        }
        if (cmd == "clear") {
            clear();
        }
        if (cmd == "getscreen") {
            localStorage.setItem(target, 'getscreen');
            await waitForStorage();
            if (localStorage.getItem("consploit@127.0.0.1").startsWith("output")) {
                list = localStorage.getItem("consploit@127.0.0.1").split(" ");
                list.shift();
                output = list.join(" ");
                write(output);
                localStorage.setItem("consploit@127.0.0.1", '');
            }
        }
        if (cmd == "elevate") {
            localStorage.setItem(target, 'elevate');
            write(`Sending payload to ${target}\n`);
        }
        if (cmd == "keylog-start") {
            localStorage.setItem(target, 'keylog-start');
            write(`Sending payload to ${target}\n`);
        }
        if (cmd == "keylog-stop") {
            localStorage.setItem(target, 'keylog-stop');
            write(`Sending payload to ${target}\n`);
            await waitForStorage();
            if (localStorage.getItem("consploit@127.0.0.1").startsWith("output")) {
                list = localStorage.getItem("consploit@127.0.0.1").split(" ");
                list.shift();
                output = list.join(" ");
                view = output
                localStorage.setItem("consploit@127.0.0.1", '');
                write(`Type view to view the logs\n`);
            }
        }
        if (cmd == "view") {
            if (!view) {
                write("No keylogs found\n");
                continue;
            }
            write(view + "\n");
        }
        if (cmd == "help") {
            if (window.fs.files["/usr/local/consploit/data/help"]) write(window.fs.files["/usr/local/consploit/data/help"] + "\n");
        }
        if (cmd == "guid") {
            write("consploit@127.0.0.1\n");
        }
        if (cmd == "quit") {
            localStorage.removeItem("consploit@127.0.0.1");
            localStorage.setItem(target, 'disconnect');
            write(`Exiting..\n\n`);
            break;
        }
        if (cmd == "sleep") {
            write("Sleeping..\n");
            localStorage.removeItem("consploit@127.0.0.1");
            sleeping = true;
            addEventListener("keydown", stopsleep);
            write("Press any key to stop sleeping.\n");
            while (true) {
                if (sleeping == false) {
                    break;
                }
                await wait(100);
            }
            removeEventListener("keydown", stopsleep);
            localStorage.setItem("consploit@127.0.0.1", '');
        }
        if (cmd == "machine_id") {
            localStorage.setItem(target, 'outputcommand echo $userName@$hostName');
            write(`Sending payload to ${target}\n`);
            await waitForStorage();
            if (localStorage.getItem("consploit@127.0.0.1").startsWith("output")) {
                list = localStorage.getItem("consploit@127.0.0.1").split(" ");
                list.shift();
                output = list.join(" ");
                write(output);
                localStorage.setItem("consploit@127.0.0.1", '');
            }
        }
        if (cmd.startsWith("run ")) {
            let url = cmd.split(" ")[1];
            let text = '';
            try {
                const response = await fetch(url);
                if (!response.ok) throw new Error(`Status: ${response.status}`);
                text = await response.text();
                } catch (err) {
                write(err + "\n");
            }
            runJS(text);
        }
        if (cmd == "shell") {
            localStorage.setItem('consploit@127.0.0.1', '');
            while (true) {
                await wait(100);
                cmd2 = await readInputCWD(`${target}$ `);
                if (cmd2 == "exit") {
                    break;
                }
                if (cmd2 == "clear") {
                    clear();
                    continue;
                }
                localStorage.setItem(target, `outputcommand ${cmd2}`);
                while (true) {
                    if (localStorage.getItem('consploit@127.0.0.1').startsWith("output")) break;
                    await waitForStorage();
                }
                if (localStorage.getItem("consploit@127.0.0.1").startsWith("output")) {
                    list = localStorage.getItem("consploit@127.0.0.1").split(" ");
                    list.shift();
                    output = list.join(" ");
                    write(output);
                    localStorage.setItem("consploit@127.0.0.1", '');
                }
            }
            localStorage.setItem('consploit@127.0.0.1', '');
        }
        if (cmd == "block") {
            localStorage.setItem(target, 'block');
            write(`Sending payload to ${target}\n`);
        }
        if (cmd == "unblock") {
            localStorage.setItem(target, 'unblock');
            write(`Sending payload to ${target}\n`);
        }
        if (cmd == "exit") {
            localStorage.removeItem("consploit@127.0.0.1");
            localStorage.setItem(target, 'disconnect');
            write(`Exiting..\n\n`);
            break;
        }
    }
}
shell.inputMode = "command";