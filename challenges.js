// Copy this object to add a challenge. Never store the plaintext flag here.
// flagHash is the lowercase hexadecimal result of the local hash tool.
// salt is the base64 salt printed by the local hash tool.
const CHALLENGES = [
  
  {
    id: 'neele-files',
    title: 'The Neele Files',
    category: 'osint',
    difficulty: 'Easy',
    points: 250,
    description:"Did you miss something in 1926 ? Maybe it's time to buy a new tote bag!             A forgotten report holds the key to this case. Can you uncover the place behind the story?                   Flag format: FLAG{PLACE_NAME}",
    hints: [
      { text: 'Start by checking the source dated 1926.', cost: 25 },
      { text: 'Compare the two location names mentioned in the historical sources.', cost: 50 }
    ],
    files: [],
    connection: '',
    salt: '/7zdjqA1gWC6UpjMh9EYmQ==',
    flagHash: '81a03824511194082997c645ee4f98a021bf29ff58a0a9819a0fc9c6bbd947cb'
  }
];
