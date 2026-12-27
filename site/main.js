const steps = document.querySelectorAll('.steps details');
const screens = [
  ['verification', 'Requirement coverage', 'DR-3 failed and DR-1 and DR-4 passed'],
  ['follow-up', 'Follow-up', 'The failed baseline compared with two successful retests'],
  ['skill-updates', 'Skill updates', 'A proposed draft storage instruction awaiting owner approval']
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
