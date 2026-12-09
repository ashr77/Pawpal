/**
 * Example Knowledge Hub articles (Phase 4 / FR-17).
 *
 * Every article paraphrases general information from the cited page. Each reference URL
 * was opened and checked on 9 Dec 2026. No diagnosis, prescriptions or doses. The UI
 * adds an educational-use notice to every article.
 *
 * Idempotent: an article is inserted only if none with the same title exists, and
 * existing articles are never modified. Safe to run more than once.
 */
const ARTICLES = [
  {
    title: 'Everyday foods that are dangerous for cats and dogs',
    animal_type: 'General',
    category: 'Harmful Foods',
    reference_title: 'People Foods to Avoid Feeding Your Pets (ASPCA Animal Poison Control)',
    reference_url: 'https://www.aspca.org/pet-care/aspca-poison-control/people-foods-avoid-feeding-your-pets',
    content: `Many foods that are safe for people can make cats and dogs seriously ill. Keep the following out of reach and never offer them as treats.

Chocolate, coffee and anything with caffeine can cause vomiting, diarrhoea, hyperactivity, an abnormal heart rhythm, tremors and seizures. Dark and baking chocolate are the most dangerous.

Grapes and raisins have been linked to kidney damage in dogs. Avoid them completely, even in small amounts.

Onions, garlic and chives (fresh, cooked or powdered) can irritate the stomach and damage red blood cells. Cats are especially sensitive.

Xylitol, a sweetener found in some sugar-free gum, sweets and baked goods, can cause a dangerous drop in blood sugar and liver damage. Early signs include vomiting, tiredness and poor coordination.

Alcohol and raw yeast dough can cause vomiting, poor coordination, breathing problems and tremors. Rising dough can also swell inside the stomach.

Macadamia nuts can cause weakness, wobbliness, tremors and overheating in dogs.

What to do: if you think your pet has eaten something harmful, contact a veterinarian straight away, even if your pet seems fine. Take the food packaging with you if you can.`,
  },
  {
    title: 'Grooming and hygiene basics for cats',
    animal_type: 'Cat',
    category: 'Hygiene & Grooming',
    reference_title: 'Cat Grooming Tips (ASPCA)',
    reference_url: 'https://www.aspca.org/pet-care/cat-care/cat-grooming-tips',
    content: `Cats groom themselves, but regular help from you keeps their coat, claws, ears and teeth healthy and lets you notice problems early.

Brushing: brush once or twice a week. Long-haired cats may need brushing every few days to prevent mats.

Nails: trim every ten days to two weeks with proper cat nail clippers. Cut only the clear tip and never the pink part (the quick), which contains nerves and blood vessels.

Ears: check the ears once a week. Clean only the visible outer part with a cotton ball and a cat ear cleaner. Never push anything into the ear canal.

Teeth: use a toothbrush and toothpaste made for cats. Never use human toothpaste.

Eyes: wipe away crust with a damp cotton ball, using a fresh one for each eye. Do not use eye drops unless a veterinarian has prescribed them.

Bathing: most cats rarely need a bath. If one is needed, use lukewarm water and a shampoo made for cats.

See a veterinarian if you notice discharge, cloudiness or squinting in the eyes, limping or constant licking of a paw, bad breath, drooling or loose teeth. If your cat strongly resists grooming, a veterinarian or professional groomer can help.`,
  },
  {
    title: 'What should a pet rabbit eat? Hay, greens and fresh water',
    animal_type: 'Rabbit',
    category: 'Nutrition',
    reference_title: 'What do rabbits eat? Rabbit diet advice (RSPCA)',
    reference_url: 'https://www.rspca.org.uk/adviceandwelfare/pets/rabbits/diet',
    content: `A rabbit's digestive system and teeth depend on a diet that is mostly fibre.

Hay and grass come first: about 85% of the diet should be good-quality hay or fresh grass, and it should be available at all times. A rough guide is a bundle of hay about the size of your rabbit every day.

Leafy greens: about 10% of the diet should be a variety of washed leafy greens.

Pellets or nuggets: only about 5% of the diet. Muesli-style mixes are not recommended, because rabbits tend to pick out the sugary pieces.

Treats: carrots and fruit are high in sugar and should be occasional treats only. Fruit pips are poisonous.

Water: fresh, clean water must always be available. Change it twice a day and clean bowls or bottles daily.

Change the diet gradually: a sudden change can upset a rabbit's digestion. Move to a new diet slowly, over about two to four weeks.

Warning sign: a rabbit that refuses food needs to see a veterinarian promptly, because dental disease or gut stasis may be the cause.`,
  },
  {
    title: 'Feeding pet birds safely',
    animal_type: 'Bird',
    category: 'Nutrition',
    reference_title: 'What to Feed Your Pet Bird (RSPCA)',
    reference_url: 'https://www.rspca.org.uk/adviceandwelfare/pets/birds/diet',
    content: `A varied, balanced diet helps pet birds such as budgerigars and other small parrots stay healthy.

Seed alone is not enough: seed mixes are high in fat and low in calcium and vitamins A and D. Birds fed mostly seed can become overweight and develop fatty liver and nutritional deficiencies.

A better balance for parrots is mostly formulated pellets, plus a smaller share of washed fresh fruit and vegetables. Small parrots like budgerigars still enjoy some seed every day, but it should be only a small part of the diet.

Never feed avocado, which is highly poisonous to parrots.

Changing the diet: switch foods gradually. While you do, weigh your bird regularly and keep an eye on the droppings.

Watch the droppings: a change in their colour, consistency or how often they appear can be an early sign of illness. If you notice changes or your bird is losing weight, contact a veterinarian who treats birds.`,
  },
  {
    title: 'Vaccination basics for dogs and cats',
    animal_type: 'General',
    category: 'Vaccination & Prevention',
    reference_title: 'Vaccinations for Your Pet (ASPCA)',
    reference_url: 'https://www.aspca.org/pet-care/general-pet-care/vaccinations-your-pet',
    content: `Vaccines prepare your pet's immune system to fight serious infectious diseases. Not every pet needs every vaccine. Your veterinarian will recommend a schedule based on your pet's age, health, lifestyle and local disease risks.

Core vaccines for dogs usually include parvovirus, distemper, canine hepatitis and rabies.

Core vaccines for cats usually include panleukopenia, feline calicivirus, feline herpesvirus type I and rabies.

Other ("non-core") vaccines depend on where your pet lives and how much contact it has with other animals.

Puppies and kittens usually start a series of vaccinations at around six to eight weeks old, with the last dose of the series at about 16 weeks.

Adult pets need boosters. Depending on the vaccine, this may be every year or every three years.

After a vaccination: mild, short-lived tiredness, reduced appetite or a sore injection site can happen. Contact your veterinarian if you are worried about a reaction.

Tip: record each vaccination and its next due date in your pet's PawPal health records, and the dashboard will remind you when it is due.`,
  },
  {
    title: 'When should my cat see a vet? Common warning signs',
    animal_type: 'Cat',
    category: 'Warning Signs',
    reference_title: 'General Cat Care (ASPCA)',
    reference_url: 'https://www.aspca.org/pet-care/cat-care/general-cat-care',
    content: `Cats often hide illness, so small changes can matter.

Routine care: take your cat for a veterinary check-up at least once a year, and straight away if it is sick or injured.

Contact a veterinarian if any of these last more than a day or two:
- not eating (loss of appetite)
- vomiting
- diarrhoea
- unusual tiredness or hiding (lethargy)

Other signs worth a veterinary check:
- eye discharge, watering, cloudiness, squinting or keeping an eye closed
- limping, favouring a leg or licking one paw constantly
- strong mouth odour, drooling, difficulty chewing or loose teeth

Never give your cat medicine that was not prescribed for it by a veterinarian. Many human medicines are poisonous to cats.

If your cat has trouble breathing, has collapsed, has a serious injury or may have eaten something poisonous, treat it as an emergency and go to a veterinary clinic immediately. PawPal's Vet Directory lists clinics with emergency service.`,
  },
];

async function seedArticles(client, authorId = null) {
  let inserted = 0;
  for (const a of ARTICLES) {
    const exists = await client.query('SELECT 1 FROM articles WHERE title = $1 LIMIT 1;', [a.title]);
    if (exists.rows.length) continue;
    const cat = await client.query('SELECT id FROM article_categories WHERE name = $1;', [a.category]);
    if (!cat.rows.length) throw new Error('Missing article category: ' + a.category);
    await client.query(
      `INSERT INTO articles (title, content, category_id, animal_type, reference_title, reference_url,
                             status, author_id, published_at)
       VALUES ($1, $2, $3, $4, $5, $6, 'PUBLISHED', $7, CURRENT_TIMESTAMP);`,
      [a.title, a.content, cat.rows[0].id, a.animal_type, a.reference_title, a.reference_url, authorId]
    );
    inserted++;
  }
  return inserted;
}

module.exports = { ARTICLES, seedArticles };

// Standalone: `node src/config/seed-articles.js` inserts only missing articles into DATABASE_URL.
if (require.main === module) {
  const { pool } = require('./db');
  (async () => {
    const client = await pool.connect();
    try {
      // All-or-nothing: either every missing article is inserted or none is.
      await client.query('BEGIN');
      const admin = await client.query("SELECT id FROM users WHERE role = 'ADMIN' ORDER BY created_at LIMIT 1;");
      const n = await seedArticles(client, admin.rows[0] ? admin.rows[0].id : null);
      await client.query('COMMIT');
      console.log('Knowledge Hub articles inserted: ' + n + ' (existing articles left unchanged).');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
      await pool.end();
    }
  })().catch((err) => {
    console.error('Article seeding failed:', err.message);
    process.exit(1);
  });
}
