// Keep this guard out of the standalone skill, including its portable viewer.
if (Number(process.versions.node.split('.')[0]) < 24) {
  console.error('The Everspec launcher requires Node.js 24 or newer for SQLite. Standalone mapping tools support Node.js 18+.');
  process.exit(1);
}
