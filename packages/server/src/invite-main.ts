import { createInvite, variableFor } from './invites';

// `npm run invite -- <name>`: a new invitation (docs/hosting.md). It keeps nothing: the code is on the screen only.

const variable = variableFor(process.argv[2] ?? '');
if (variable === null) {
  console.error('Usage: npm run invite -- <name>, with letters without accents, digits and _ only, such as anna.');
  process.exitCode = 1;
} else {
  const { code, value } = createInvite();
  console.log(
    [
      '',
      'The code, for this one person. It is shown only now:',
      '',
      `  ${code}`,
      '',
      'The variable, for the server. Set it in Railway and deploy. To take the invitation back, delete it and deploy:',
      '',
      `  ${variable}=${value}`,
      '',
    ].join('\n'),
  );
}
