/**
 * Krydo SUS — creates the Google Form + linked response sheet in one run.
 *
 * How to use:
 *   1. Open https://script.google.com -> New project.
 *   2. Paste this whole file, Save, select createKrydoSusForm, click Run.
 *   3. Allow permissions (Forms + Sheets in your own Drive).
 *   4. View -> Logs (or Execution log) shows the share link and edit link.
 */
function createKrydoSusForm() {
  var form = FormApp.create('Krydo Usability Study (SUS)');
  form.setDescription(
    'Research study on the Krydo verifiable-credential app (Bennett University). ' +
    'Ethereum Sepolia TESTNET only - no real money. We never ask for seed phrases or private keys. ' +
    'Takes about 15-20 minutes. You may stop at any time.'
  );
  form.setCollectEmail(false);
  form.setProgressBar(true);

  form.addMultipleChoiceItem()
    .setTitle('Consent: I have read the study information and agree to take part.')
    .setChoiceValues(['I agree'])
    .setRequired(true);

  form.addTextItem()
    .setTitle('Participant code (given by the researcher, e.g. P07)')
    .setRequired(true);

  form.addMultipleChoiceItem()
    .setTitle('Have you used a crypto wallet (e.g. MetaMask) before?')
    .setChoiceValues(['Yes, regularly', 'Yes, a few times', 'No, never'])
    .setRequired(true);

  form.addPageBreakItem().setTitle('Tasks (fill after doing each task in the app)');

  var tasks = [
    'Task 1: Connect wallet on Sepolia and sign in',
    'Task 2: Receive / request one credential',
    'Task 3: Generate a "score above threshold" proof and open its share link / QR',
    'Task 4: Verify the proof on a second device or private window without a wallet'
  ];
  tasks.forEach(function (t) {
    form.addMultipleChoiceItem()
      .setTitle(t + ' - did you complete it?')
      .setChoiceValues(['Completed without help', 'Completed with help', 'Could not complete'])
      .setRequired(true);
  });

  form.addTextItem()
    .setTitle('Total time for all four tasks (minutes, approx.)')
    .setRequired(false);

  form.addPageBreakItem().setTitle('System Usability Scale (1 = Strongly disagree, 5 = Strongly agree)');

  var sus = [
    'I think that I would like to use this system frequently.',
    'I found the system unnecessarily complex.',
    'I thought the system was easy to use.',
    'I think that I would need the support of a technical person to be able to use this system.',
    'I found the various functions in this system were well integrated.',
    'I thought there was too much inconsistency in this system.',
    'I would imagine that most people would learn to use this system very quickly.',
    'I found the system very cumbersome to use.',
    'I felt very confident using the system.',
    'I needed to learn a lot of things before I could get going with this system.'
  ];
  sus.forEach(function (q, i) {
    form.addScaleItem()
      .setTitle('Q' + (i + 1) + '. ' + q)
      .setBounds(1, 5)
      .setLabels('Strongly disagree', 'Strongly agree')
      .setRequired(true);
  });

  form.addParagraphTextItem()
    .setTitle('Anything confusing or that you would change? (optional)')
    .setRequired(false);

  var sheet = SpreadsheetApp.create('Krydo SUS responses');
  form.setDestination(FormApp.DestinationType.SPREADSHEET, sheet.getId());

  Logger.log('Share with participants: ' + form.getPublishedUrl());
  Logger.log('Edit form: ' + form.getEditUrl());
  Logger.log('Responses sheet: ' + sheet.getUrl());
}
