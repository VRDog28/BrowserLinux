function waitForStorage() {
    return new Promise(resolve => {
        const done = () => {
            window.removeEventListener("storage", done);
            clearTimeout(timer);
            resolve();
        };
        const timer = setTimeout(done, 5000);
        window.addEventListener("storage", done);
    });
}
let arg = "";
if (shell.args && shell.args[0] == "stop") {
    return 1;
}
shell.inputMode = "sshd";
let user = `${shell.userName}@127.0.0.1:22`
let connecteduser = ''
let connectuser
let connectpass
localStorage.setItem(user, '');
clear();
while(true) {
    if (!localStorage.getItem(user).startsWith('connect')) {
        await waitForStorage();
    } else {
        connectuser = localStorage.getItem(user).split(" ");
        connectpass = ''
        if (connectuser && connectuser.length === 3) {
            connectpass = connectuser[2]
            connectuser = connectuser[1]
        } else {
            write("sshd: Invalid connection attempt\n\n");
            localStorage.setItem(user, '');
            continue;
        }
        write(`sshd: Connection attempt from '${connectuser}'\n`);
        if (localStorage.getItem(connectuser) == null) {
            write(`sshd: '${connectuser}': Disconnected\n\n`);
            localStorage.setItem(user, '');
            continue;
        }
        if (connectpass != fs.meta["/etc"]?.[".superuser"]) {
            write(`sshd: '${connectuser}': Disconnected: Invalid password\n\n`);
            localStorage.setItem(user, '');
            localStorage.setItem(connectuser, 'invalid');
            continue;
        }
        write(`sshd: '${connectuser}': Connected\n\n`);
        shell.cwd = shell.home
        localStorage.setItem(connectuser, 'connected ' + shell.cwd);
        connecteduser = connectuser
        break;
    }
}
let command = ''
let orginalwrite = write
let capturedWrite = ''
write = (text) => {
    capturedWrite += text;
}
let runningsshd = true
function handleKeydown(e) {
    if (e.ctrlKey && e.key.toLowerCase() === "c") {
        runningsshd = false;
        document.removeEventListener("keydown", handleKeydown);
    }
}
document.addEventListener("keydown", handleKeydown);
while(true) {
    if (localStorage.getItem(user).startsWith('disconnect')) {
        localStorage.setItem(user, '')
        write = orginalwrite;
        write(`sshd: User ${connecteduser} disconnected\n\n`);
        document.removeEventListener("keydown", handleKeydown);
        executeCommand("sshd");
        return 0;
    }
    if (!runningsshd) {
        localStorage.removeItem(user, '');
        write = orginalwrite;
        break;
    }
    if (!localStorage.getItem(user).startsWith('command')) {
        await waitForStorage();
    } else {
        if (localStorage.getItem(user).split(' ').length < 3) {
            localStorage.setItem(user, '')
            continue;
        }
        if (localStorage.getItem(user).split(' ')[1] != connecteduser) {
            localStorage.setItem(user, '')
            continue;
        }
        splitted = localStorage.getItem(user).split(' ');
        command = splitted.slice(2);
        command = command.join(" ");
        capturedWrite = ''
        await executeCommand(command);
        localStorage.setItem(connecteduser, 'cwd ' + shell.cwd + ' write ' + capturedWrite)
        capturedWrite = ''
        localStorage.setItem(user, '')
    }
}
shell.inputMode = "command";
clear();
prompt();