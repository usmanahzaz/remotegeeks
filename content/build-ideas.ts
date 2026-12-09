import type { BuildIconName } from '@/components/build/BuildIcon';

/**
 * The idea chips under the home page prompt box. Each one asks what it is for, then writes a full, specific prompt
 * so people start from something the builder can do a good job with. `custom` is used when they type their own
 * niche: {niche} is replaced with what they typed.
 */
export type BuildIdea = { label: string; hint: string; prompt: string };
export type BuildIdeaKind = {
  id: string;
  label: string;
  icon: BuildIconName;
  ask: string;
  placeholder: string;
  custom: string;
  ideas: BuildIdea[];
};

export const ideaKinds: BuildIdeaKind[] = [
  {
    id: 'website',
    label: 'Website',
    icon: 'globe',
    ask: 'What kind of business is the website for?',
    placeholder: 'e.g. dog groomer, yoga studio, wedding planner',
    custom:
      'A website for my {niche}. A home page that says clearly what we do and who it is for, a services page with prices, a gallery of our work, reviews from happy customers, opening hours with a map, and a contact section with phone, WhatsApp and email buttons. Modern, warm design that looks great on phones.',
    ideas: [
      { label: 'Restaurant or café', hint: 'Menu, hours, find us', prompt: 'A website for my restaurant. A home page with big photos of our best dishes, a full menu with prices split into starters, mains and desserts, opening hours, a map and directions, and a button to call us to book a table. Warm and inviting, with the menu easy to read on a phone.' },
      { label: 'Salon or barber', hint: 'Services, prices, team', prompt: 'A website for my hair salon. Show our services with prices and how long each takes, our team with a photo and a short bio for each stylist, a gallery of recent cuts and colours, reviews from clients, opening hours, and a big "Call to book" button. Stylish and modern.' },
      { label: 'Gym or studio', hint: 'Classes, timetable, plans', prompt: 'A website for my fitness studio. A bold home page, our classes with a short description and level for each, a weekly timetable, membership plans with prices, trainer profiles, member success stories, and a free trial sign-up section. Energetic design with strong colours.' },
      { label: 'Clinic or dentist', hint: 'Treatments, team, trust', prompt: 'A website for my dental clinic. A calm, trustworthy home page, treatments with a plain explanation and starting price for each, our dentists with qualifications, patient reviews, insurance we accept, opening hours, a map, and an emergency phone number at the top of every page.' },
      { label: 'Law or accounting firm', hint: 'Services, people, contact', prompt: 'A website for my accounting firm. A professional home page, the services we offer for small businesses and individuals, our partners with photos and experience, a few client stories, an FAQ about tax deadlines, and a clear contact section. Clean, serious design in navy and white.' },
      { label: 'Real estate agent', hint: 'Listings, valuations', prompt: 'A website for my real estate agency. Property listings with photos, price, bedrooms and area that people can filter, a page for each property, a section about selling with us, our agents with phone numbers, and a "Get a free valuation" call to action. Elegant and premium.' },
      { label: 'Photographer or creative', hint: 'Portfolio, packages', prompt: 'A portfolio website for my photography business. A full-screen gallery home page, separate galleries for weddings, portraits and events, packages with prices, an about page with my story, kind words from clients, and an enquiry section. Minimal design that lets the photos shine.' },
      { label: 'Builder or trades', hint: 'Jobs, areas, quotes', prompt: 'A website for my building company. Services like extensions, kitchens and roofing, a gallery of finished jobs with before and after photos, the towns we cover, reviews, our accreditations, and a big "Get a free quote" section with our phone number. Solid, trustworthy design.' },
    ],
  },
  {
    id: 'app',
    label: 'App',
    icon: 'layers',
    ask: 'What should the app help you run?',
    placeholder: 'e.g. cleaning company, tutoring, car repairs',
    custom:
      'An app for my {niche}. Customers create an account, send us a request with details and photos, and follow its status from New to Done. My team signs in to see every request on one board, assign it to someone, update the status and leave notes. Simple and clear on phones and computers.',
    ideas: [
      { label: 'Client portal', hint: 'Projects, files, approvals', prompt: 'A client portal for my design agency. Clients sign in to see their projects, the current stage of each, files we have shared, and things waiting for their approval, which they can approve or comment on. My team sees every client and project on one board and moves projects through stages.' },
      { label: 'Repairs and requests', hint: 'Report, track, fix', prompt: 'An app for the flats I rent out. Tenants sign in to report a problem with a description and photos, and see whether it is new, booked in or fixed. I see all requests in one list sorted by urgency, add notes, set a visit date and mark them done.' },
      { label: 'Classes and members', hint: 'Bookings, visits, staff', prompt: 'An app for my gym. Members sign in, book a place in a class from this week’s timetable and cancel if they can’t come. Each class has a limit. Staff add classes, see who is booked, and mark attendance. Members see how many visits they have left this month.' },
      { label: 'Students and lessons', hint: 'Lessons, homework, progress', prompt: 'An app for my tutoring business. Students sign in to see their upcoming lessons, homework with due dates, and progress notes from their tutor. Tutors add lessons, set homework, mark it done and write a short note after each lesson. Parents can see their child’s page too.' },
      { label: 'Orders for pickup', hint: 'Menu, orders, kitchen', prompt: 'An ordering app for my takeaway. Customers pick items from the menu, choose a pickup time and get an order number. The kitchen sees new orders appear on a screen, marks them as cooking and then ready, and the customer sees the status change.' },
      { label: 'Sales leads (CRM)', hint: 'Pipeline, notes, follow-ups', prompt: 'A simple CRM for my sales team. Add leads with company, contact details and deal value, move them through stages from New to Won or Lost, write notes after each call, and see a list of who needs a follow-up today. A summary shows the total value in each stage.' },
      { label: 'Events and tickets', hint: 'Sign-ups, check-in', prompt: 'An app for my events. Guests sign up for an event, get a ticket with a QR code, and see event details. I create events with a date, place and number of places, see who is coming, and check guests in at the door from my phone.' },
    ],
  },
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: 'trend',
    ask: 'What do you want to keep an eye on?',
    placeholder: 'e.g. my coffee shops, website leads, deliveries',
    custom:
      'A dashboard for my {niche}. Big totals at the top for today, this week and this month, clear charts showing how things change over time, a table I can search and filter, and a simple form to add new entries. Clean and easy to read at a glance.',
    ideas: [
      { label: 'Sales and revenue', hint: 'Totals, best sellers, stock', prompt: 'A sales dashboard for my shop. Revenue, number of orders and average order value for this week, a chart of daily revenue, best-selling products, and a warning list of products that are running low. I add sales and products from simple forms.' },
      { label: 'Money in and out', hint: 'Income, costs, profit', prompt: 'A finance dashboard for my small business. I add income and expenses with a date, amount and category. It shows profit for each month, a chart of income against costs, where the money goes by category, and which invoices are still unpaid.' },
      { label: 'Projects and team', hint: 'Deadlines, workload', prompt: 'A project dashboard for my team. Every project with its owner, deadline and status, a chart of how much work each person has, projects that are late in red, and a weekly summary of what was finished. I can add and update projects.' },
      { label: 'Leads and marketing', hint: 'Sources, conversion', prompt: 'A marketing dashboard for my business. I log new leads with where they came from, like Google, Instagram or referrals. It shows leads per week, the best sources, how many became customers, and a table of recent leads I can filter.' },
      { label: 'Stock and inventory', hint: 'Levels, reorders', prompt: 'An inventory dashboard for my warehouse. Every product with how many we have, where it is stored and the reorder level, items below that level highlighted, stock coming in and going out each day, and the total value of our stock.' },
      { label: 'Customer support', hint: 'Tickets, response times', prompt: 'A support dashboard for my team. Open tickets by priority, how long customers wait for a first reply, tickets closed this week by each person, and a list of the oldest open tickets. We add and update tickets from a simple form.' },
    ],
  },
  {
    id: 'mobile',
    label: 'Mobile app',
    icon: 'phone',
    ask: 'What is the phone app for?',
    placeholder: 'e.g. running club, nail salon, dog walking',
    custom:
      'An iPhone and Android app for my {niche}. People create an account, see what is new on a home screen, book or order what they need, and get a clear confirmation. A profile screen shows their history. Friendly design with big buttons that are easy to tap.',
    ideas: [
      { label: 'Loyalty stamp card', hint: 'Stamps, rewards, menu', prompt: 'An iPhone and Android app for my café. Customers sign up and get a digital stamp card. Staff add a stamp each time they buy a coffee by entering the customer’s code, and after 10 stamps they get a free drink. The app also shows our menu and opening hours.' },
      { label: 'Appointments', hint: 'Book, reschedule, remind', prompt: 'An iPhone and Android app for my nail salon. Clients pick a treatment, a stylist and a free time slot, then see their upcoming appointments and can cancel or move them. My staff see the day’s bookings in a simple list.' },
      { label: 'Workout tracker', hint: 'Plans, logs, streaks', prompt: 'An iPhone and Android app for my personal training clients. Each client sees the workout plan I set for them, logs the weights and reps they did, and sees their progress over time with a streak for training days in a row. I see every client’s log.' },
      { label: 'Club or community', hint: 'News, events, members', prompt: 'An iPhone and Android app for my running club. Members see club news, upcoming runs with time, place and distance, and tap to say they are coming. A members list shows who is in the club, and admins post news and add runs.' },
      { label: 'Orders and delivery', hint: 'Order, track, reorder', prompt: 'An iPhone and Android app for my bakery. Customers browse today’s bakes, add them to an order, choose delivery or pickup and a time, and follow the order status. They can repeat a past order with one tap. We see and update orders from our side.' },
      { label: 'Habit and study', hint: 'Goals, reminders, progress', prompt: 'An iPhone and Android app that helps students build study habits. They set daily goals, tick off study sessions with a timer, see a weekly chart of their progress and keep a streak going. Bright, encouraging design.' },
    ],
  },
  {
    id: 'store',
    label: 'Online store',
    icon: 'box',
    ask: 'What will you sell?',
    placeholder: 'e.g. scented candles, vintage clothes, honey',
    custom:
      'An online store for my {niche}. A home page with featured products, a shop page with categories and filters, a page for each product with photos, price and description, a shopping cart, and a checkout form for delivery details. Beautiful product photos and a design that feels premium.',
    ideas: [
      { label: 'Clothing and fashion', hint: 'Sizes, collections', prompt: 'An online store for my clothing brand. A striking home page with the new collection, a shop with filters for category, size and colour, product pages with several photos, size guide and price, a cart, and a checkout for delivery details. Bold, editorial design.' },
      { label: 'Handmade and crafts', hint: 'Story, products', prompt: 'An online store for my handmade candles. A home page that tells our story, products by scent family with photos, burn time and price, a gift set section, a cart, and checkout for delivery details. Soft, natural design with lots of white space.' },
      { label: 'Food and drink', hint: 'Boxes, subscriptions', prompt: 'An online store for my small-batch coffee roastery. Coffees with origin, tasting notes, roast level and price, a choice of whole bean or ground, a monthly subscription option, a cart, and checkout. Rich, warm design.' },
      { label: 'Beauty and skincare', hint: 'Routines, ingredients', prompt: 'An online store for my skincare brand. Products by skin type and concern, product pages with ingredients, how to use it and reviews, a "build your routine" section, a cart and checkout. Clean, calm design in soft colours.' },
      { label: 'Plants and home', hint: 'Care tips, gifts', prompt: 'An online store for my plant shop. Plants with photos, size, light needs and price, filters for easy-care and pet-safe plants, care tips on every product page, gift wrapping as an option, a cart and checkout. Fresh, green design.' },
      { label: 'Digital downloads', hint: 'Templates, guides', prompt: 'An online store for my digital templates. Products with preview images, what is included, file format and price, categories like planners and social media, customer reviews, a cart and checkout. Modern, colourful design.' },
    ],
  },
  {
    id: 'booking',
    label: 'Booking',
    icon: 'calendar',
    ask: 'What do people book with you?',
    placeholder: 'e.g. surf lessons, photo studio, car valeting',
    custom:
      'A booking site for my {niche}. Customers choose what they want, pick a free date and time, enter their name, phone and email, and get a confirmation page. I sign in to see all bookings by day, block off times I am not available, and cancel or move bookings.',
    ideas: [
      { label: 'Haircuts and beauty', hint: 'Services, staff, slots', prompt: 'A booking site for my barber shop. Customers choose a service, a barber and a free time slot, then enter their name and phone number to confirm. I sign in to see the day’s bookings for each barber, block off breaks and days off, and cancel bookings.' },
      { label: 'Therapy or coaching', hint: 'Sessions, packages', prompt: 'A booking site for my therapy practice. Clients choose an intro call or a 50-minute session, pick a time from my availability, and fill in a short form before booking. I see upcoming sessions, set my weekly hours, and block holidays.' },
      { label: 'Classes and lessons', hint: 'Group places, levels', prompt: 'A booking site for my pottery classes. People see upcoming classes with date, level and places left, and book one or more places. When a class is full it shows a waiting list. I sign in to add classes and see who is coming.' },
      { label: 'Restaurant tables', hint: 'Party size, times', prompt: 'A table booking site for my restaurant. Guests choose a date, a time and how many people, add a note for allergies or occasions, and get a confirmation. I see bookings for each evening, set how many tables we have, and close dates.' },
      { label: 'Rooms and stays', hint: 'Dates, rooms, prices', prompt: 'A booking site for my guest house. Guests pick check-in and check-out dates, see which rooms are free with photos and nightly price, and send a booking with their details. I see a calendar of all bookings and mark rooms unavailable.' },
      { label: 'Rentals and equipment', hint: 'Items, days, returns', prompt: 'A booking site for my bike rental shop. Customers choose a bike type, pick-up date and number of days, and see the total price before booking. I see which bikes are out, which are due back today, and mark them returned.' },
    ],
  },
];

/** Full example prompts for the Shuffle button: one tap fills the box with a complete idea. */
export const shuffleIdeas: string[] = [
  'A booking site for my barber shop. Customers pick a barber, a service and a free time, and I see the day’s bookings on my phone.',
  'An app for my cleaning company where customers book a clean, add notes about their home, and see when the cleaner is on the way. My team sees their jobs for the day.',
  'A website for my Italian restaurant with our menu and prices, big photos of the food, opening hours, a map, and a button to call and book a table.',
  'A dashboard for my online shop that shows sales this week, best-selling products, average order value and items that are running low.',
  'An iPhone and Android app for my café with a digital stamp card: 10 coffees and the next one is free. Staff add stamps with the customer’s code.',
  'An online store for my handmade soaps with products by scent, gift boxes, a cart and a checkout for delivery details.',
  'A client portal for my marketing agency where clients see their campaigns, approve posts before they go out, and download monthly reports.',
  'An app for my guitar lessons where each student sees their next lesson, the songs they are learning and their practice streak.',
];
