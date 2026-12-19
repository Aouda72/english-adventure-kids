'use strict';

const choice = (label, icon, effect = '') => ({label, icon, effect});
const listen = (line, answer, ...options) => ({line, answer, options});
const speak = (line, sample, extend, choices = [], actions = null, keywords = []) => ({line, sample, extend, choices, actions, keywords});
const command = (line, sample, extend, actions) => speak(line, sample, extend, Object.keys(actions), actions);

const players = [
  choice('Blue player','👕','pass-blue'), choice('Red player','👕','pass-red'),
  choice('Green player','👕','pass-green'), choice('Yellow player','👕','pass-yellow')
];
const footballMoves = [
  choice('Kick','⚽','kick'), choice('Move left','⬅️','left'), choice('Move right','➡️','right'),
  choice('Stop','✋','stop'), choice('Run to the goal','🥅','goal')
];
const hoops = [
  choice('Bounce the ball','🏀','bounce'), choice('Pass the ball','🤝','pass'),
  choice('Shoot','🎯','shoot'), choice('Jump','⬆️','jump'),
  choice('Stop','✋','stop'), choice('Dribble three times','3️⃣','dribble')
];
const legends = [
  choice('Michael Jordan','23'), choice('Kobe Bryant','24'),
  choice('LeBron James','👑'), choice('Stephen Curry','🎯')
];
const bag = [
  choice('Goggles','🥽','pack'),choice('Swimsuit','🩱','pack'),choice('Towel','🟪','pack'),
  choice('Water bottle','🧴','pack'),choice('Shoes','👟'),choice('Football','⚽'),
  choice('Winter coat','🧥'),choice('Swimming cap','🧢','pack')
];
const swimming = [
  choice('Move your arms','💪','arms'),choice('Kick your legs','🦵','legs'),choice('Float','⭐','float'),
  choice('Swim slowly','🐢','slow'),choice('Swim fast','💨','fast'),choice('Stop','✋','stop')
];
const sea = [choice('Turtle','🐢','turtle'),choice('Fish','🐠','fish'),choice('Dolphin','🐬','dolphin'),choice('Treasure chest','🟡','treasure')];
const bricks = [
  choice('Red brick','🟥','red'),choice('Two wheels','⚫','wheels'),choice('Blue brick','🟦','blue'),choice('Big brick','🟨','big')
];
const robot = [
  choice('Three eyes','👀','eyes'),choice('Green arms','🟩','arms'),choice('Two legs','🦿','legs')
];

const worlds = [
  {id:'football', name:'Football Stadium', icon:'⚽', coach:'Coach Max', face:'🧢', badge:'Football Star',
   missions:[
    {title:'Meet Your Coach', icon:'👋', intro:'Hello! Welcome to my football team!', steps:[
      {...speak("What’s your explorer name?",'My name is Captain Fox.','Start with “My name is” and add your explorer nickname.'), starter:'My name is'},
      speak('Do you like football?','Yes, I do.','Tell me why you like it, or name a sport you prefer.',['Yes, I do.','No, I don’t.']),
      speak('What do you like to play?','I like to play football.','Say what you play and who you play with.',['I play football.','I play basketball.'])
    ]},
    {title:'Listen and Pass', icon:'⚽', intro:'Listen and help me move the ball.', steps:[
      listen('Pass the ball to the player in blue!','Blue player',...players),
      listen('Pass to the player in red.','Red player',...players),
      listen('Kick the ball.','Kick',...footballMoves),
      listen('Move left.','Move left',...footballMoves),
      listen('Move right.','Move right',...footballMoves),
      listen('Stop the ball.','Stop',...footballMoves),
      listen('Run to the goal.','Run to the goal',...footballMoves),
      speak('Who did you pass the ball to?','I passed to the red player.','Describe two things you did on the pitch.',['The red player.','The blue player.'])
    ]},
    {title:'Become the Coach', icon:'📣', intro:'Your turn to coach the team!', steps:[
      command('What should I do?','Kick the ball!','Give a command in a complete sentence.',{'Kick':'kick','Pass':'pass','Run':'goal','Stop':'stop'}),
      command('What should I do next?','Pass the ball!','Give a different command.',{'Kick':'kick','Pass':'pass','Run':'goal','Stop':'stop'}),
      speak('What did we practise today?','We practised passing.','Tell me two things your team practised.',['We practised kicking.','We practised passing.'])
    ]},
    {title:'Football Interview', icon:'🎙️', host:'The Reporter', intro:'Welcome to our football interview!', steps:[
      speak("What's your favourite football team?",'I like …','Tell me why you like that team.'),
      speak("Who's your favourite player?",'My favourite player is …','Tell me what that player does well.'),
      speak('Can you play football?','Yes, I can.','Tell me where you play.',['Yes, I can.','I’m learning.']),
      speak('Are you a goalkeeper or a striker?','I am a striker.','Tell me what you do in that position.',['Goalkeeper.','Striker.']),
      speak("What's your favourite football trick?",'I like the step-over.','Describe your trick, then ask me about mine.')
    ]}
  ]},
  {id:'basketball', name:'Basketball Arena', icon:'🏀', coach:'Coach Jordan',face:'🧑🏽‍🏫', badge:'Basketball Champion',
   missions:[
    {title:'Basketball Training', icon:'🏀', intro:'Welcome to the court! Listen to each move.', steps:[
      ...['Bounce the ball','Pass the ball','Shoot','Jump','Stop','Dribble three times'].map(line => listen(line + '!',line,...hoops)),
      speak('Which move did you enjoy?','I liked shooting.','Tell me which move you liked and why.',['I liked shooting.','I liked dribbling.'])
    ]},
    {title:'Who Am I?',icon:'🏅',intro:'Listen to clues about four basketball legends.',steps:[
      listen('He is famous for shooting three-pointers.','Stephen Curry',...legends),
      listen('He won six NBA championships with the Chicago Bulls.','Michael Jordan',...legends),
      listen('He played his entire NBA career for the Los Angeles Lakers and wore number twenty-four.','Kobe Bryant',...legends),
      listen('His nickname is King James.','LeBron James',...legends),
      speak('Who would you like to watch play?','I would like to watch Stephen Curry.','Say who you would watch and what you want to see.',legends.map(item => item.label))
    ]},
    {title:'Basketball Commentary',icon:'🎤',intro:'You are the commentator. Watch the court!',steps:[
      {...speak('What is the player doing?','He is running.','Describe his direction and speed.',[],null,['running','run','jogging','jog']),demo:'goal'},
      {...speak('What is the player doing now?','He is dribbling.','Describe how many times he bounces the ball.',[],null,['dribbling','dribble','bouncing','bounce']),demo:'dribble'},
      {...speak('What happened?','He shoots. He scores!','Describe the shot like an excited commentator.',[],null,['shoot','shoots','shot','score','scores','scored','basket']),demo:'shoot'}
    ]},
    {title:'Meet the Reporter',icon:'🎙️',host:'The Reporter',intro:'Our basketball star is here!',steps:[
      speak('What is your team called?','My team is called the Tigers.','Invent a name and tell me your team colours.'),
      speak('What do you do well?','I can pass the ball.','Tell me two things you do well.',['I can shoot.','I can pass.']),
      speak('How did you feel when you scored?','I felt happy.','Tell me how you felt and what your team said.',['Happy.','Excited.'])
    ]}
  ]},
  {id:'swimming',name:'Swimming Island',icon:'🐬',coach:'Captain Splash',face:'🤿',badge:'Swimming Explorer',
   missions:[
    {title:'Pack Your Swimming Bag',icon:'🎒',intro:'We’re going swimming! What do we need?',steps:[
      listen('Find the goggles.','Goggles',...bag),
      speak('What do goggles help you do?','They help me see underwater.','Explain when you wear goggles.',['See underwater.','Keep water out of my eyes.']),
      listen('Pack your swimsuit.','Swimsuit',...bag),
      speak('What colour is your swimsuit?','My swimsuit is blue.','Describe your swimsuit.',['It’s blue.','It’s green.']),
      listen('Find the towel.','Towel',...bag),
      speak('When do you use a towel?','After swimming.','Say why you use a towel.',['After swimming.','When I am wet.']),
      listen('Pack your water bottle.','Water bottle',...bag),
      speak('What is in your bottle?','There is water in my bottle.','Tell me what you like to drink after swimming.'),
      listen('Find the swimming cap.','Swimming cap',...bag),
      speak('Where do you wear your swimming cap?','On my head.','Tell me where you wear your cap and your goggles.')
    ]},
    {title:'Swimming Instructions',icon:'🏊',intro:'Help your swimmer follow the instructions.',steps:[
      ...swimming.map(item => listen(item.label + '.',item.label,...swimming)),
      speak('What can your swimmer do?','My swimmer can float.','Tell me two things your swimmer can do.',['They can float.','They can swim fast.'])
    ]},
    {title:'Underwater Adventure',icon:'🐠',intro:'Let’s look under the water.',steps:[
      listen('Can you see the turtle? Tap the turtle.','Turtle',...sea),
      listen('Where is the fish? Tap the fish.','Fish',...sea),
      listen('Find the dolphin.','Dolphin',...sea),
      {...speak('What colour is the treasure chest?','The treasure chest is gold.','Describe the treasure chest and where it is.',['Gold.','It is gold.'],null,['gold','golden','yellow']),demo:'treasure'},
      speak('What did you see underwater?','I saw a turtle.','Describe two things you saw.')
    ]},
    {title:'Swimming Conversation',icon:'💬',intro:'Let’s talk about swimming.',steps:[
      speak('Do you like swimming?','Yes, I do.','Tell me what you enjoy about swimming.',['Yes, I do.','No, I don’t.']),
      speak('Can you swim?','I am learning to swim.','Tell me something you can do in the water.',['Yes, I can.','I’m learning.']),
      speak("What's your favourite swimming style?",'I like freestyle.','Describe how you move your arms or legs.'),
      speak('Do you like the sea or the swimming pool?','I like the pool.','Tell me why you prefer it.',['The sea.','The pool.'])
    ]}
  ]},
  {id:'building',name:'Brick City',icon:'🧱',coach:'Professor Brick',face:'🥸',badge:'Master Builder',
   missions:[
    {title:'Build a Car',icon:'🚗',intro:'I need your help building a car!',steps:[
      listen('Find the red brick.','Red brick',...bricks),
      listen('Choose two wheels.','Two wheels',...bricks),
      listen('Put the blue brick on top.','Blue brick',...bricks),
      listen('Make the car bigger. Choose the big brick.','Big brick',...bricks),
      speak('What did you build?','I built a car.','Describe the car and say where you would drive it.',['A car.','I built a car.'])
    ]},
    {title:'Build a Crazy Robot',icon:'🤖',intro:'Let’s build a silly robot.',steps:[
      listen('Give your robot three eyes!','Three eyes',...robot),
      listen('Make its arms green!','Green arms',...robot),
      listen('Add two legs!','Two legs',...robot),
      speak('What can your robot do?','My robot can dance.','Give your robot a name and describe what it can do.')
    ]},
    {title:'Describe Your Creation',icon:'✨',intro:'Tell me about your invention.',steps:[
      {...speak('What did you build?','I built a robot.','Describe what you made and how you made it.'),demo:'eyes'},
      speak('What colour is it?','It is green.','Describe two different parts.'),
      speak('Is it big or small?','It is very big.','Compare it to something in the room.',['Big.','Small.']),
      speak('Can it fly?','Yes, it can fly.','Tell me where it can go.',['Yes, it can.','No, it can’t.']),
      speak("What's its name?",'Its name is …','Tell me its name and why you chose it.')
    ]},
    {title:'Help the Inventor',icon:'💡',intro:'I keep mixing things up. Can you help?',steps:[
      {...speak('This is a banana, right?','No! It’s a car!','Tell me what it is and how you know.',['It’s a car.','It has wheels.'],null,['car','vehicle','wheels']),demo:'wheels'},
      {...speak('This robot has two eyes, right?','No. It has three eyes.','Tell me what else you can see.',['Three eyes.','It has three eyes.'],null,['three']),demo:'eyes'},
      speak('The arms are red, right?','No. The arms are green.','Describe the arms and another part.',['Green.','The arms are green.'],null,['green'])
    ]}
  ]}
];
