await wait(1000);
clear();
await runFile("/bin/bash.js");
await runFile("/etc/dump.js");
if (shell.dump.includes("lock")) { write("This system is locked!"); return; }
window.shell.aliases = {};
let before = shell.userPermission
shell.userPermission = 4
await executeCommand("mnt /boot 0");
shell.userPermission = before
runFile("/bin/terminal.js");
