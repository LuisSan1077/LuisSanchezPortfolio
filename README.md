# Luis Sanchez · Portfolio

**Aspiring product manager.** Florida State Economics and IT student. Open to PM internships and APM roles.

**[luissan1077.github.io/LuisSanchezPortfolio](https://luissan1077.github.io/LuisSanchezPortfolio/)** · [Résumé (PDF)](Luis_Sanchez_Resume.pdf) · [LinkedIn](https://www.linkedin.com/in/luis-sanchez-3a9812260/)

![Portfolio home page](docs/home.jpg)

## What's inside

- **How I build products:** discovery and research, strategy and roadmapping, delivery and metrics.
- **Experience and skills:** product manager and business analyst internships, undergraduate research and a tech fellowship, plus skills, tools, education and certifications, all on one page.
- **Projects and case studies:** [Techno Blockz](https://luissan1077.github.io/TechnoBlockz.github.io/), [RAVE.EXE](https://luissan1077.github.io/Rave.exe/) (a beat-synced music visualizer), NLP for social determinants of health, [Chroma Kei](https://chromakei.pages.dev/) (an anime boss-rush brawler in development), a [review sentiment visualizer](https://github.com/LuisSan1077/Review-Sentiment-analyzer) and recreated published charts.
- **Contact:** its own page with email, LinkedIn and GitHub.
- **Portfolio Island:** the Portfolio link sails the hero boat out to a low-poly island. Each of its six landmarks opens a case study. The **List** view shows the same work as plain cards.

<img src="docs/mobile.jpg" alt="Portfolio on a phone" width="260">

![Portfolio Island overview](docs/island.jpg)

![A case study open on the island](docs/island-panel.jpg)

<img src="docs/island-mobile.jpg" alt="Portfolio Island on a phone" width="260">

## Built with

A hand-written HTML page with a 3D ocean scene in three.js, responsive down to phone width, with link-preview tags so it shows a card when shared. Hosted on GitHub Pages as plain files, with no framework and no build step.

- `index.html`: the whole site, including the list view of the portfolio. Screenshots are WebP files in `img/`, loaded lazily.
- `js/island.js` and `css/island.css`: Portfolio Island. They load only when Portfolio is opened, with a real progress bar, and draw into the same three.js scene as the hero, so the hero sailboat can sail out to the island and circle it.
- Case-study text in the island is real HTML, copied at runtime from the list view, so the two views never disagree.
- Deep links: `#island`, `#techno`, `#nlp`, `#senti`, `#charts`, `#rave`, `#chroma`, `#list` and `#contact`.
- Without WebGL, or when three.js fails to load, the Portfolio link opens the list view. With reduced motion turned on, there are no waves, flights, auto-rotation or pulsing.

## Credits and privacy

- three.js r128 and its OrbitControls, self-hosted (MIT, `vendor/THREE-LICENSE.txt`). Icons: Lucide (ISC).
- All screenshots and photos are my own. No cookies, analytics or third-party requests.
