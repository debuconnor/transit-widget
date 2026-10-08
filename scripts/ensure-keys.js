// Creates src/config/keys.local.ts from the example if it does not exist yet.
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', 'src', 'config');
const target = path.join(dir, 'keys.local.ts');
if (!fs.existsSync(target)) {
  fs.copyFileSync(path.join(dir, 'keys.example.ts'), target);
  console.log('Created src/config/keys.local.ts (mock mode until keys are set).');
}
