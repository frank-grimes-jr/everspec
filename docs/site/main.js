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
    const image = document.querySelector('#example figure img');
    image.src = 'ai-native/' + file + '.png';
    image.alt = description;
    document.querySelectorAll('#example figure a').forEach(link => link.href = image.src);
    document.querySelector('#example figcaption span').textContent = '0' + (index + 1) + ' / ' + title;
  });
});

const panel = document.querySelector('#agents');
const toggle = panel.querySelector('.agent-toggle');
const preview = panel.querySelector('figure img');
const heading = panel.querySelector('h3');
const explanation = panel.querySelector('#agent-copy p');
const activity = { file: preview.getAttribute('src'), alt: preview.alt, title: heading.textContent, body: explanation.textContent };
const events = {
  file: 'ai-native/agent-events.png',
  alt: 'The conflict tester reports a lost edit. The storage builder then starts a repair.',
  title: 'Read the failure report',
  body: 'The conflict tester reproduced the lost edit. The next two events show the repair being queued and started. Open Evidence to check the result before calling the fix complete.'
};
for (const button of toggle.querySelectorAll('button')) {
  button.addEventListener('click', () => {
    const view = button.dataset.view === 'events' ? events : activity;
    for (const option of toggle.querySelectorAll('button')) option.setAttribute('aria-pressed', String(option === button));
    heading.textContent = view.title;
    explanation.textContent = view.body;
    preview.src = view.file;
    preview.alt = view.alt;
    panel.querySelector('figcaption span').textContent = button.textContent;
    for (const link of panel.querySelectorAll('figure a')) link.href = view.file;
  });
}
toggle.hidden = false;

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
