const steps = document.querySelectorAll('.steps details');
const screens = [
  ['product-map', 'Product map', 'Support desk map with three releases and separate build, validation and outcome indicators'],
  ['releases', 'Releases', 'Request intake, team routing and escalation with individual release types, goals and progress'],
  ['feature-scope', 'Queue assignment', 'Queue assignment passed validation, with its ten-minute goal still unmeasured'],
  ['project-checks', 'Local validation', 'Two HTTP checks passed and the overdue escalation check failed']
];

steps.forEach((step, index) => {
  step.addEventListener('toggle', () => {
    if (!step.open) return;
    for (const other of steps) if (step !== other) other.open = false;
    const [file, title, description] = screens[index];
    const image = document.querySelector('figure img');
    image.src = 'ai-native/' + file + '.png';
    image.alt = description;
    document.querySelectorAll('figure a').forEach(link => link.href = image.src);
    document.querySelector('figcaption span').textContent = '0' + (index + 1) + ' / ' + title;
  });
});

const copy = document.querySelector('.terminal button');
if (navigator.clipboard?.writeText) {
  copy.hidden = false;
  let reset;
  copy.addEventListener('click', async () => {
    const commands = document.querySelector('.terminal code');
    try {
      await navigator.clipboard.writeText(commands.textContent);
      copy.textContent = 'Copied ✓';
    } catch {
      window.getSelection().selectAllChildren(commands);
      copy.textContent = 'Select Copy in your browser';
    }
    clearTimeout(reset);
    reset = setTimeout(() => copy.textContent = 'Copy commands', 3000);
  });
}
