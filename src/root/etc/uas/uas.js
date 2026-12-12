window.shell.userPermission = 4
clear();
if (!fs.meta["/etc"]) fs.meta["/etc"] = {};
write("Browser Linux Setup\n");
newline();
let userName = "";
while (!userName) {
    await executeCommand('read -p "username: " REPLY');
    userName = (window.shell.REPLY || "").trim();
    if (!userName) {
        write("enter a valid username\n");
    }
}
await setVar("userName", userName);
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
let newpass = "";
async function request() {
    const pass = await readInput("password: ");
    const pass2 = await readInput("confirm password: ");
    newpass = pass
    return pass == pass2
}
while (true) {
    let condition = await request();
    if (condition && newpass != "") break;
    write("Passwords do not match or is invalid\n");
}
window.fs.meta["/etc"][".superuser"] = newpass;
await wait(1000);
fs.files["/etc/uas/setup.conf"] = "setup=1";
let config = fs.files["/etc/var.conf"] || "";
let lines = config.split("\n");
lines.pop();
config = lines.join("\n");
fs.files["/etc/profiles/default.conf"] = config;
write("\nRestarting...\n");
await saveFS1();
await wait(1000);
location.reload();
