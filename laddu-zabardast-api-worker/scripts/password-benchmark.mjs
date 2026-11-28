import bcrypt from "bcryptjs";
const password = "local-benchmark-only";
const start = process.cpuUsage();
const hash = bcrypt.hashSync(password, 10);
const hashing = process.cpuUsage(start);
const verifyStart = process.cpuUsage();
if (!bcrypt.compareSync(password, hash))
  throw new Error("bcrypt verification failed");
const verifying = process.cpuUsage(verifyStart);
const cpuMs = (usage) => (usage.user + usage.system) / 1000;
console.log({
  localCreateCpuMs: cpuMs(hashing),
  localVerifyCpuMs: cpuMs(verifying),
});
