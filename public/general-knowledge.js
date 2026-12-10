// Prompts specify a complete set. Each pipe introduces another name for the same answer.
const sets = [
  ['states','Geography','Name any of the 50 US states.',
    'California|CA, Texas|TX, Florida|FL, New York|NY, Hawaii|HI|Hawaiʻi, Alaska|AK, Washington|WA, Georgia|GA, Nevada|NV, Arizona|AZ, Colorado|CO, Massachusetts|MA, Michigan|MI, Ohio|OH, Illinois|IL, Pennsylvania|PA, Tennessee|TN, Alabama|AL, Indiana|IN, Oregon|OR, Louisiana|LA, Kentucky|KY, Utah|UT, Oklahoma|OK, North Carolina|NC, South Carolina|SC, Wisconsin|WI, Minnesota|MN, Mississippi|MS, Virginia|VA, West Virginia|WV, Kansas|KS, Arkansas|AR, Missouri|MO, Maryland|MD, Connecticut|CT, Montana|MT, Wyoming|WY, Maine|ME, Idaho|ID, Iowa|IA, Nebraska|NE, New Jersey|NJ, New Mexico|NM, New Hampshire|NH, Vermont|VT, Rhode Island|RI, Delaware|DE, North Dakota|ND, South Dakota|SD'],
  ['south-america','Geography','Name one of the 12 independent countries in South America.',
    'Brazil|Brasil, Argentina, Colombia, Peru, Chile, Uruguay, Paraguay, Ecuador, Venezuela, Bolivia, Guyana, Suriname|Surinam'],
  ['eu24','Geography','Name a country that was an EU member in 2024.',
    'France, Germany, Spain, Italy, Ireland|Republic of Ireland, Netherlands|The Netherlands|Holland, Belgium, Portugal, Greece, Sweden, Denmark, Finland, Austria, Poland, Croatia, Czechia|Czech Republic, Hungary, Romania, Bulgaria, Slovakia, Slovenia, Estonia, Latvia, Lithuania, Luxembourg, Cyprus, Malta'],
  ['elements','Science','Name a chemical element with atomic number 1 to 36. Names and symbols count.',
    'Oxygen|O, Hydrogen|H, Carbon|C, Helium|He, Nitrogen|N, Neon|Ne, Iron|Fe, Aluminium|Aluminum|Al, Calcium|Ca, Sodium|Na, Magnesium|Mg, Copper|Cu, Zinc|Zn, Fluorine|F, Chlorine|Cl, Phosphorus|P, Sulfur|Sulphur|S, Silicon|Si, Lithium|Li, Beryllium|Be, Boron|B, Argon|Ar, Potassium|K, Scandium|Sc, Titanium|Ti, Vanadium|V, Chromium|Cr, Manganese|Mn, Cobalt|Co, Nickel|Ni, Gallium|Ga, Germanium|Ge, Arsenic|As, Selenium|Se, Bromine|Br, Krypton|Kr'],
  ['alphabet','Words','Give a code word from the international NATO spelling alphabet.',
    'Alpha|Alfa, Bravo, Charlie, Delta, Echo, Foxtrot|Fox Trot, Golf, Hotel, India, Juliet|Juliett, Kilo, Lima, Mike, November, Oscar, Papa, Quebec, Romeo, Sierra, Tango, Uniform, Victor, Whiskey|Whisky, X-ray|Xray, Yankee, Zulu'],
  ['chess','Games','Name a square on a chessboard using its letter and number.',
    Array.from('edcfabgh',file=>Array.from({length:8},(_,i)=>file+(i+1))).flat().join(', ')],
  ['deck','Games','Name a specific card in a standard 52-card deck, such as “queen of hearts”.',
    ['Ace','King','Queen','Jack','10','9','8','7','6','5','4','3','2'].flatMap((rank,i)=>
      ['Hearts','Spades','Diamonds','Clubs'].map(suit=>{
        const short=rank.length>2?rank[0]:rank;
        const word=['Ace','King','Queen','Jack','Ten','Nine','Eight','Seven','Six','Five','Four','Three','Two'][i];
        return [rank+' of '+suit,word+' of '+suit,rank+' '+suit,word+' '+suit,short+suit[0]].join('|');
      })).join(', ')],
  ['zodiac','Culture','Name one of the 12 signs of the Western zodiac.',
    'Leo, Aries, Gemini, Taurus, Cancer, Libra, Virgo, Scorpio|Scorpius, Sagittarius, Aquarius, Pisces, Capricorn|Capricornus'],
  ['prem','Sport','Name a club that played in the 2024–25 Premier League.',
    'Liverpool|Liverpool FC, Arsenal|Arsenal FC, Manchester City|Man City|MCFC, Manchester United|Man Utd|Man United|MUFC, Chelsea|Chelsea FC, Tottenham Hotspur|Spurs|Tottenham, Newcastle United|Newcastle, Aston Villa|Villa, Everton, West Ham United|West Ham, Brighton & Hove Albion|Brighton, AFC Bournemouth|Bournemouth, Nottingham Forest|Notts Forest|Forest, Crystal Palace|Palace, Fulham, Brentford, Wolverhampton Wanderers|Wolves|Wolverhampton, Leicester City|Leicester, Southampton|Saints, Ipswich Town|Ipswich'],
  ['pixar','Film','Name a Pixar feature film released before 2010.',
    'Toy Story, Finding Nemo, The Incredibles|Incredibles, Cars, Up, Monsters Inc|Monsters Incorporated, WALL-E|WALL E|Walle, Ratatouille, Toy Story 2|Toy Story Two, A Bug’s Life|A Bugs Life|Bugs Life'],
  ['olympics','Sport','Name a city that hosted the Summer Olympic events (including equestrian events) from 1948 through 2024.',
    'London, Paris, Tokyo, Los Angeles|LA, Beijing|Peking, Rio de Janeiro|Rio, Sydney, Athens, Barcelona, Atlanta, Seoul, Moscow, Montreal, Munich|München, Mexico City|Ciudad de México, Rome|Roma, Melbourne, Stockholm, Helsinki'],
  ['disney','Film','Name one of the 13 official Disney Princess characters as of 2024.',
    'Cinderella, Ariel, Belle, Snow White, Jasmine, Mulan|Fa Mulan, Rapunzel, Moana|Vaiana, Tiana, Aurora|Briar Rose|Sleeping Beauty, Merida, Pocahontas, Raya'],
  ['months','Everyday','Name a calendar month, in English or as a three-letter abbreviation.',
    'January|Jan, February|Feb, March|Mar, April|Apr, May, June|Jun, July|Jul, August|Aug, September|Sep|Sept, October|Oct, November|Nov, December|Dec'],
  ['olympian','Mythology','Name an Olympian from the traditional Twelve of Greek mythology. Both Hestia and Dionysus count.',
    'Zeus, Hera, Poseidon, Athena, Apollo|Apollon, Artemis, Aphrodite, Ares, Hermes, Hephaestus|Hephaistos, Demeter, Hestia, Dionysus|Dionysos'],
  ['track','Music','Name a track from the original UK edition of the Beatles’ Abbey Road (including the hidden track).',
    'Come Together, Something, Here Comes the Sun, Octopus’s Garden|Octopuses Garden, Oh! Darling, Maxwell’s Silver Hammer, I Want You (She’s So Heavy)|I Want You, Because, You Never Give Me Your Money, Sun King, Mean Mr Mustard|Mean Mister Mustard, Polythene Pam, She Came In Through the Bathroom Window, Golden Slumbers, Carry That Weight, The End, Her Majesty'],
  ['intl','Sport','Name a team that reached the round of 16 at the 2022 men’s FIFA World Cup.',
    'Argentina, France, England, Brazil|Brasil, Portugal, Spain, Netherlands|The Netherlands|Holland, Croatia, Morocco, Japan, South Korea|Korea Republic|Republic of Korea, Australia, USA|United States|US|United States of America, Senegal, Poland, Switzerland'],
  ['bond','Film','Name a live-action feature film in which Sean Connery, Roger Moore or Timothy Dalton plays James Bond. Never Say Never Again counts.',
    'Goldfinger, Dr No|Doctor No, From Russia with Love, Thunderball, You Only Live Twice, Diamonds Are Forever, Never Say Never Again, Live and Let Die, The Man with the Golden Gun, The Spy Who Loved Me, Moonraker, For Your Eyes Only, Octopussy, A View to a Kill, The Living Daylights, Licence to Kill|License to Kill'],
  ['capital','Geography','Name a national capital of one of the 27 countries in the European Union in 2024.',
    'Paris, Berlin, Rome|Roma, Madrid, Dublin, Amsterdam, Brussels|Bruxelles|Brussel, Lisbon|Lisboa, Athens|Athina, Stockholm, Copenhagen|København, Helsinki, Vienna|Wien, Warsaw|Warszawa, Zagreb, Prague|Praha, Budapest, Bucharest|Bucuresti, Sofia, Bratislava, Ljubljana, Tallinn, Riga, Vilnius, Luxembourg|Luxembourg City, Nicosia|Lefkosia, Valletta'],
  ['primes','Numbers','Name any prime number below 100.',
    '2|two, 3|three, 5|five, 7|seven, 11|eleven, 13|thirteen, 17|seventeen, 19|nineteen, 23|twenty three, 29|twenty nine, 31|thirty one, 37|thirty seven, 41|forty one, 43|forty three, 47|forty seven, 53|fifty three, 59|fifty nine, 61|sixty one, 67|sixty seven, 71|seventy one, 73|seventy three, 79|seventy nine, 83|eighty three, 89|eighty nine, 97|ninety seven']
];
export const generalKnowledge = sets.map(([id,category,text,answers])=>['wide-'+id,category,text,[answers],null]);
