import {
  BarChart2,
  Code,
  Map,
  Music,
  Tv,
  ShoppingCart,
  Vote,
  Users,
  Bike,
  Gamepad2,
  BookOpen,
  Building2,
  Heart,
  Calendar,
  Shirt,
  Clapperboard,
  Activity,
  Sprout,
  LucideIcon,
} from "lucide-react";

// Import portfolio images
import genderInequalityImg from "@/assets/portfolio/gender-inequality-parliament.webp";
import electionsImg from "@/assets/portfolio/trend-elections-ghana.webp";
import musicPlaysImg from "@/assets/portfolio/music-plays-2023.webp";
import consumerJourneyImg from "@/assets/portfolio/consumer-purchase-journey.webp";
import customerCommitmentImg from "@/assets/portfolio/customer-commitment-study.webp";
import accraMapImg from "@/assets/portfolio/accra-map-layers.webp";
import rugratsImg from "@/assets/portfolio/rugrats-viz.webp";
import boondocksImg from "@/assets/portfolio/boondocks-viz.webp";
import salesOverviewImg from "@/assets/portfolio/sales-overview.webp";
import ghanaianDayNamesImg from "@/assets/portfolio/ghanaian-day-names.webp";
import cyclisticRidesImg from "@/assets/portfolio/cyclistic-rides.webp";
import willSmithImg from "@/assets/portfolio/will-smith-filmography.webp";
import streetNamesAccraImg from "@/assets/portfolio/street-names-accra.webp";
import injustice2Img from "@/assets/portfolio/injustice-2.webp";
import ghana2016ElectionsImg from "@/assets/portfolio/ghana-2016-elections.webp";
import africanWritersBooksImg from "@/assets/portfolio/african-writers-books.webp";
import hrDashboardImg from "@/assets/portfolio/hr-dashboard.webp";
import bobMarleyTributeImg from "@/assets/portfolio/bob-marley-tribute.webp";
import inukkiImg from "@/assets/portfolio/inukki-app.webp";
import brickdexImg from "@/assets/portfolio/brickdex-app.webp";
import reelfeelImg from "@/assets/portfolio/reelfeel-app.webp";
import thyveImg from "@/assets/portfolio/thyve-app.webp";
import reelfeelDiscoverJune from "@/assets/portfolio/reelfeel/discover-june.webp";
import reelfeelDiaryJune from "@/assets/portfolio/reelfeel/diary-june.webp";
import reelfeelDiscoverLater from "@/assets/portfolio/journey/reelfeel-01.webp";
import plantfamOffshoots from "@/assets/portfolio/plantfam/offshoots.webp";
import plantfamTommy from "@/assets/portfolio/plantfam/tommy.webp";
import plantfamDoctor from "@/assets/portfolio/plantfam/plant-doctor.webp";
import plantfamGrowPatch from "@/assets/portfolio/plantfam/grow-patch.webp";
import plantfamGreenThumb from "@/assets/portfolio/plantfam/green-thumb.webp";
import plantfamJungle from "@/assets/portfolio/journey/plantfam-06.webp";
import reelfeelDiaryGrid from "@/assets/portfolio/journey/reelfeel-02.webp";
import reelfeelWatchlist from "@/assets/portfolio/journey/reelfeel-03.webp";
import reelfeelSearch from "@/assets/portfolio/journey/reelfeel-04.webp";
import reelfeelProfile from "@/assets/portfolio/journey/reelfeel-05.webp";
import reelfeelDetail from "@/assets/portfolio/reelfeel/detail-june.webp";
import plantfamImg from "@/assets/portfolio/journey/plantfam-01.webp";
import plantfamTodayOct from "@/assets/portfolio/journey/plantfam-04.webp";
import plantfamTodayNov from "@/assets/portfolio/plantfam/today-nov.webp";
import plantfamTodayDec from "@/assets/portfolio/plantfam/today-dec.webp";
import plantfamTodayDecDone from "@/assets/portfolio/plantfam/today-dec-done.webp";

export interface Project {
  id: number;
  slug: string;
  title: string;
  description: string;
  fullDescription: string;
  category: string | string[];
  image: string;
  externalLink: string;
  icon: LucideIcon;
  tools: string[];
  year: string;
  collaborators?: string;
  pdfUrl?: string;
  codeSnippet?: string;
  customCaseStudy?: boolean;
  /**
   * Archive switch. `true` keeps the project in the codebase — its data, its
   * case study, its route — but pulls it out of every listing (portfolio grid,
   * filters, featured). Direct links to /portfolio/<slug> still resolve.
   * Flip back to `false` (or delete the line) to bring it out of the archive.
   */
  hidden?: boolean;
  /** One-line result, shown on the Portfolio card and at the top of the project page. */
  impact?: string;
  /** A short credit for images I don't own, shown on the Portfolio card. */
  imageCredit?: string;
  /** Case-study summary shown at the top of the project page. */
  /** Summary shown under the project header. Every part is optional: a case study
   * fills question → recommendation, a visualization can use stats + shows only. */
  atAGlance?: {
    stats?: { value: string; label: string }[];
    question?: string;
    approach?: string;
    finding?: string;
    shows?: string;
    recommendation?: string;
  };
  /** Slug of a blog post with the full write-up of this project. */
  blogSlug?: string;
  /** Overrides the label on the project's call-to-action button. */
  ctaLabel?: string;
  /** A live web demo with sample data, shown in a phone frame (see AppDemo). */
  demo?: { src: string; poster: string; note: string };
  /**
   * Optional second call-to-action, rendered as an outline button beside the
   * primary one. Use for a TestFlight build sitting alongside a public listing.
   */
  secondaryLink?: { url: string; label: string };
  /** Design iterations shown as a row of screens after the description. */
  iterations?: {
    title: string;
    intro?: string;
    steps: { image: string; label: string; caption: string }[];
  };
  /** More description, shown after the iterations (same formatting as fullDescription). */
  afterIterations?: string;
  /** A tour of other features as phone screens, shown after the description. Same shape as iterations. */
  features?: {
    title: string;
    intro?: string;
    steps: { image: string; label: string; caption: string }[];
  };
}

// Helper to get display categories (always returns array)
export const getCategories = (category: string | string[]): string[] => {
  return Array.isArray(category) ? category : [category];
};

const unsortedProjects: Project[] = [
  {
    id: 1,
    slug: "gender-inequality-parliament",
    title: "Gender Inequality in Ghana's Parliament",
    description:
      "Interactive infographic analyzing gender representation across parliamentary sessions, regional distribution, and party representation from 1960-2020.",
    fullDescription: `This visualization explores the journey of female representation in Ghana's Parliament since independence. The female voice has yet to be fully heard in Ghana's parliament since independence. In 1960, Mabel Dove Danquah, a journalist, became the first female elected to parliament when she won the Ga Rural seat.

The infographic analyzes:
Historical Timeline: Tracking the number of women MPs from the 1st Parliament to the 7th Parliament (2016), showing a gradual increase from 7 women (out of 129 members) in 1979 to 36 women (out of 275 members) in 2016.
Regional Representation: Breaking down female representatives across all 16 regions of Ghana, with Greater Accra leading in female representation.
Party Representation: Examining how the NDC and NPP, Ghana's dominant parties, compare in terms of female candidates elected.
The Need for Women in Power: Highlighting the importance of gender equality in political decision-making.

A collaboration between Lawer Akrofi and Maureen Dzifa Quist.`,
    category: "Tableau",
    image: genderInequalityImg,
    externalLink:
      "https://public.tableau.com/views/InequalityinGhanasParliament_15997884283440/InequalityinGhanasParliament2?:language=en-US&:sid=&:redirect=auth&:display_count=n&:origin=viz_share_link",
    icon: Users,
    tools: ["Tableau", "Data Research", "Infographic Design"],
    year: "2020",
    collaborators: "Lawer Akrofi",
  },
  {
    id: 2,
    slug: "trend-of-elections-ghana",
    title: "Trend of Elections in Ghana",
    description:
      "Comprehensive visualization of Ghana's electoral history, examining voting patterns, regional preferences, and macroeconomic factors affecting election results.",
    fullDescription: `Since the first presidential election in 1992 following the country's transition to multi-party democracy, Ghana has held seven presidential elections with the two major parties (NDC and NPP) alternating power.

This visualization explores:
- Vote Trends: Tracking the total votes received by NDC and NPP from 1992 to 2016, showing how electoral support has shifted over time.
- Regional Analysis: An interactive map showing which party won in each region and year, revealing regional voting patterns and strongholds.
- Macroeconomic Factors: Examining whether GDP per capita, inflation rates, and unemployment rates correlate with election outcomes.
- Predictive Analysis: Using historical data to explore whether economic factors can predict future election results.

The data reveals interesting patterns about how Ghanaians vote and what factors influence their decisions at the polls.`,
    category: "Tableau",
    image: electionsImg,
    externalLink:
      "https://public.tableau.com/views/TrendofElections/TrendofElections?:language=en-US&:sid=&:redirect=auth&:display_count=n&:origin=viz_share_link",
    icon: Vote,
    tools: ["Tableau", "Data Analysis", "Geographic Mapping"],
    year: "2020",
  },
  {
    id: 3,
    slug: "music-plays-2023",
    title: "Know Me By My 2023 Music Plays",
    description:
      "Personal data visualization of Apple Music listening habits - 27,215 minutes of music analyzed by top songs, monthly patterns, and listening trends.",
    fullDescription: `They often say music is food for the soul, and I find great pleasure in immersing myself in its beautiful melodies. This year, I listened to about 27,215 minutes of music, savoring various genres.

This personal data visualization explores:
- Top 15 Songs Played: Featuring "All Over" by Magixx as the #1 most played song with 157 plays (433.7 minutes), followed by "Xtra Cool" by Young Jonn and "Sinner" by Adekunle Gold & Lucky Daye.
- Top 100 Plays by Month: A radial visualization showing the distribution of top songs across all 12 months, with peaks during February, March, April, May, and July corresponding to road trips and international travels.
- Monthly Listening Patterns: A bar chart showing total minutes listened each month, with March (3,294 minutes) being the highest.

This visualization tells the story of my year through the music I listened to. It shows when I travelled, my moods and what I like to listen to.`,
    category: ["Data Viz 4 Fun", "Tableau"],
    image: musicPlaysImg,
    externalLink:
      "https://public.tableau.com/views/MyMusicPlays2023/MYMUSICPLAYS?:language=en-US&:sid=&:redirect=auth&:display_count=n&:origin=viz_share_link",
    icon: Music,
    tools: ["Tableau", "Apple Music Data", "Personal Analytics"],
    year: "2023",
    atAGlance: {
      stats: [
        { value: "27,215", label: "minutes of music in 2023" },
        { value: "157", label: "plays of my #1 song, All Over by Magixx" },
        { value: "3,294", label: "minutes in March, my top month" },
      ],
      shows:
        "My listening peaked in February to May and in July, the months of my road trips and international travel.",
    },
  },
  {
    id: 4,
    slug: "places-accra-map",
    title: "Places I Have Been To in Accra",
    description:
      "Interactive map using parameter actions and map layers in Tableau, with places I've visited across Greater Accra in categories you can toggle on and off.",
    fullDescription: `This project demonstrates the use of map layers and parameters in Tableau. Parameter actions give end-users of a dashboard more control in terms of interactivity, while map layers allow adding multiple layers of geographic data to a map.

Key features include:
- Interactive Layer Controls: Toggle on/off different location categories including Desserts, Malls, Recreational Centers, Restaurants & Bars, Beaches, Salons, Cafés, Supermarkets, and Roads.
- Geographic Data Sources: Using shapefiles from data.gov.gh for Greater Accra roads and Google Maps coordinates for personal location history.
- Technical Implementation: Combining QGIS for location selection by radius with Tableau for visualization.

I made this visualization to practise Tableau's advanced mapping, and to map my own favourite places in Accra.`,
    category: "Tableau",
    image: accraMapImg,
    externalLink:
      "https://public.tableau.com/views/ParametersXMapLayers/PARAMETERSXLAYERS?:language=en-US&:sid=&:redirect=auth&:display_count=n&:origin=viz_share_link",
    icon: Map,
    tools: ["Tableau", "QGIS"],
    year: "2022",
  },
  {
    id: 5,
    slug: "rugrats-analysis",
    title: "Rugrats: Animated Series Analysis",
    description:
      "Creative data visualization exploring the Rugrats animated series (1991-2001) - season ratings, character timelines, and episode premier history.",
    fullDescription: `Rugrats reveals the world from a baby's point of view. Everything looks bigger, more mysterious and uncontrollable. Angelica, the oldest, likes to terrorize her cousin, Tommy, and his friends, and is famous for screaming, "You stupid babies!" The adults in the series are often clueless.

This visualization explores:
- Season Ratings: Average ratings for all 9 seasons, with Season 2 achieving the highest average rating of 7.532 and Season 1 at 7.160.
- Character Profiles: Introducing the main characters including Tommy Pickles (main protagonist), Chuckie Finster (Tommy's best friend), Angelica Pickles (main antagonist), Reptar (fictional dinosaur), and Spike (family pet).
- Timeline: Tracking when each season premiered from 1991 to 2002, showing the show's evolution over more than a decade.
- Number of Votes: Visualizing audience engagement across all 9 seasons.

Data sourced from Wikipedia, IMDb, Fandom, and Pinterest with sound from Redringtones.`,
    category: ["Data Viz 4 Fun", "Tableau"],
    image: rugratsImg,
    externalLink:
      "https://public.tableau.com/views/Rugrats/Rugrats?:language=en-US&:sid=&:redirect=auth&:display_count=n&:origin=viz_share_link",
    icon: Tv,
    tools: ["Tableau", "IMDb Data", "Creative Design"],
    year: "2022",
    atAGlance: {
      stats: [
        { value: "9", label: "seasons" },
        { value: "7.532", label: "Season 2 average rating, the highest" },
      ],
      shows:
        "Season 2 was the best rated season, ahead of Season 1 at 7.160.",
    },
  },
  {
    id: 6,
    slug: "boondocks-analysis",
    title: "The Boondocks: Series Deep Dive",
    description:
      "Visual analysis of The Boondocks animated series featuring character breakdowns, episode ratings per season, and series timeline from 2005-2014.",
    fullDescription: `Cantankerous Robert "Granddad" Freeman is the legal guardian of his grandsons, 10-year-old revolutionary Huey and 8-year-old Riley, a product of contemporary rap culture. After moving the family from Chicago's South Side to the safety of suburban Woodcrest (aka the boondocks), Granddad hopes to ignore the grandkids and enjoy his golden years in peace.

This visualization explores:
- Series Overview: 4 seasons, 55 episodes, first aired November 6, 2005, last aired June 23, 2014.
- Character Classification: Main characters (Huey, Robert, Riley Freeman), secondary characters (Thomas Lancaster DuBois, Sarah DuBois, Jazmine DuBois), other major characters (Uncle Ruckus, Ed Wuncler Jr., and more), and recurring characters.
- Rating per Episode: Bar chart visualizations showing episode ratings across all 4 seasons, featuring character illustrations of Riley and Robert.
- Votes per Season: Circular visualization showing audience engagement trends.

Data sourced from IMDb and Wikipedia, with icons from The Noun Project and audio from YouTube.`,
    category: ["Data Viz 4 Fun", "Tableau"],
    image: boondocksImg,
    externalLink:
      "https://public.tableau.com/views/TheBoondocks/THEBOONDOCKS?:language=en-US&:sid=&:redirect=auth&:display_count=n&:origin=viz_share_link",
    icon: Tv,
    tools: ["Tableau", "IMDb Data", "Creative Design", "Audio Integration"],
    year: "2022",
  },
  {
    id: 7,
    slug: "sales-overview-dashboard",
    title: "Sales Overview Dashboard",
    description:
      "Executive sales dashboard with KPI tracking, regional breakdowns, sales trends, and category analysis for business intelligence reporting.",
    fullDescription: `A comprehensive executive dashboard designed for tracking sales performance across multiple dimensions. This dashboard demonstrates proficiency in creating business intelligence solutions that enable data-driven decision making.

Key features include:
- KPI Cards: Total Sales ($13,794), Total Profit ($1,030), Total Quantity (256), and Profit Percentage (7.47%) for the selected region.
- Regional Filtering: Filter views by different regions (Central, East, West, South) with a date selector for temporal analysis.
- Breakdown by State: Ranked list showing sales performance by state, from Michigan ($2,903) to Oklahoma ($11).
- Sales Trend Analysis: Time series visualization showing sales patterns from 2015-2019 with notable peaks and valleys.
- Top Sellers: Identifying best-performing products including Phones ($2,832), Chairs ($2,424), and Appliances ($2,382).
- Category Breakdown: Sparklines showing sales trends for Furniture, Office Supplies, and Technology segments.
- Export Options: PDF and image export functionality for reporting.`,
    category: "Tableau",
    image: salesOverviewImg,
    externalLink:
      "https://public.tableau.com/views/SalesOverview_16081326841510/salesoverview?:language=en-US&:sid=&:redirect=auth&:display_count=n&:origin=viz_share_link",
    icon: ShoppingCart,
    tools: ["Tableau", "Business Intelligence", "KPI Design"],
    year: "2023",
    atAGlance: {
      stats: [
        { value: "$13,794", label: "total sales" },
        { value: "$1,030", label: "total profit" },
        { value: "7.47%", label: "profit percentage" },
      ],
      shows:
        "In the region shown, Michigan leads state sales at $2,903, and Phones ($2,832), Chairs ($2,424) and Appliances ($2,382) are the top sellers.",
    },
  },
  {
    id: 8,
    slug: "consumer-purchase-journey",
    title: "Consumer Purchase Journey Analysis",
    description:
      "Market research project analyzing consumer buying behavior for smart home products using qualitative research methods and customer insights frameworks.",
    fullDescription: `Research Objectives:
- Analyze the consumer buying journey to better understand their decision-making process
- Assess customer satisfaction with the product and likelihood of repeat purchases
- Determine whether customers would recommend the products to others
- Explore the relationship model between the company and the customer
- Identify complementary quantitative research opportunities

Meet Brittany:
A business owner and mother of two who purchased a robot vacuum for convenience. Her journey began when she moved to a new home and was looking for cleaning supplies.

Key Insights:
- Purchase decisions influenced by Amazon reviews and Prime membership
- Smartphone connectivity is a valued feature over traditional vacuums
- Visual content (pictures & videos) played a significant role in purchase decisions
- Price comparison with traditional vacuums justified the investment`,
    category: "Consumer Research",
    image: consumerJourneyImg,
    externalLink: "#",
    icon: Code,
    tools: ["Consumer Research", "Qualitative Analysis"],
    year: "2024",
    pdfUrl: "/documents/consumer-purchase-journey.pdf",
    impact: "Interviewed a buyer 1:1 to map their path from new home to repeat customer, and proposed how to measure it at scale.",
    atAGlance: {
      stats: [
        { value: "6", label: "stages in the buying journey" },
        { value: "2+ yrs", label: "of use, still satisfied" },
        { value: "3", label: "metrics proposed: CSAT, NPS, repurchase" },
      ],
      question: "Why do people buy a robot vacuum, and will they come back and recommend it?",
      approach: "Ran a 1:1 in-depth interview with a buyer, then mapped it into a purchase journey, satisfaction drivers and a customer relationship model.",
      finding:
        "Convenience and smartphone control drove the purchase; Amazon reviews (4.5 stars and up) and Prime delivery decided where. Two years on she is satisfied, has recommended it to a friend and wants the upgraded model.",
      recommendation: "Measure satisfaction, recommendation (NPS) and intent to repurchase in a follow-up survey, and offer upgrades to satisfied owners.",
    },
  },
  {
    id: 9,
    slug: "customer-commitment-study",
    title: "Customer Commitment Study",
    description:
      "Five-factor customer commitment analysis for Crew's Cup using Python - examining economic, forced, habitual, normative, and affective commitment drivers.",
    fullDescription: `Background:
Crew's Cup underwent ownership changes, leading to customer churn rates of 70% annually. Through strategic interventions including the return of popular instructors and positive media coverage, churn was reduced to 60%. This analysis examines how to further improve retention.

Five-Factor Commitment Model:
1. Economic Commitment: Loyalty driven by benefits gained from being a customer
2. Forced Commitment: When customers feel compelled to stay due to external pressures
3. Habitual Commitment: Routine-based loyalty from consistent usage patterns
4. Normative Commitment: Moral or values-based connection to the brand
5. Affective Commitment: Emotional attachment and genuine love for the brand

Investment Options Analyzed:
- Monk's Strategy: Addressing normative commitment through brand values
- Proposed Subscription: Economic commitment through stable pricing
- Instructor's New Product: Reducing forced commitment through variety`,
    category: ["Python", "Consumer Research"],
    image: customerCommitmentImg,
    externalLink: "#",
    icon: Code,
    tools: ["Python", "Survey Analysis", "Cluster Analysis", "Customer Analytics", "Consumer Research"],
    year: "2024",
    pdfUrl: "/documents/customer-commitment-study.pdf",
    impact: "Found that members stay for value, not loyalty to the brand, and recommended a brand-values campaign over a new subscription.",
    atAGlance: {
      stats: [
        { value: "1,500", label: "survey responses analyzed" },
        { value: "3", label: "customer segments" },
        { value: "5", label: "commitment factors" },
        { value: "70% → 60%", label: "annual churn before the study" },
      ],
      question: "Crew's Cup was losing members after a change of ownership. Which investment would keep them longest?",
      approach:
        "Analyzed survey responses from 1,500 members (data provided by my professor), using factor analysis, clustering into 3 segments and a regression on intent to stay, all in Python.",
      finding:
        "Economic and habitual commitment drive intent to stay the most. Normative commitment, feeling loyal to what the brand stands for, is low in every segment, and forced commitment has no significant effect.",
      recommendation:
        "The Monk's Strategy: a brand-values campaign to rebuild loyalty, instead of a subscription or a new instructor product.",
    },
    codeSnippet: `import pandas as pd
import seaborn as sns
import numpy as np 
import matplotlib.pyplot as plt 
from sklearn.preprocessing import StandardScaler
from sklearn.cluster import KMeans
from factor_analyzer import FactorAnalyzer
import pingouin as pg

crewsCup = pd.read_csv("crews-cup-data.csv")
crewsCup.head()

# copy original df and store treatment to add back in later 
crewsCup = crewsCup.copy()
treatmentCol = crewsCup["treatment"] 

# drop categorical vars 
crewsCup = crewsCup.drop(["treatment", "id"], axis=1)

scaledFeatures = StandardScaler()
crewsCup = pd.DataFrame(scaledFeatures.fit_transform(crewsCup), columns=crewsCup.columns)

# create the scree plot 
fa = FactorAnalyzer(rotation=None)
fa.fit(crewsCup)

# get eigenvalues to see how many factors to keep 
eigenvalues, vectors = fa.get_eigenvalues()

# elbow plot 
plt.plot(range(1, len(eigenvalues) + 1), eigenvalues, marker="o")
plt.title("Scree Plot for EFA")
plt.xlabel("Number of Factors")
plt.ylabel("Eigenvalue")
plt.show()

# print eigenvalues to see which are > 1
np.set_printoptions(suppress=True, precision=3)
print("Eigenvalues:", eigenvalues)

# using five factors 
fiveFactors = FactorAnalyzer(n_factors=5, rotation="Varimax")
fiveFactors.fit(crewsCup)

# Get variance of each factor
varianceExplainedFiveF = fiveFactors.get_factor_variance()
print(round(varianceExplainedFiveF[1].sum()*100))

# get factor loadings
loadings = fiveFactors.loadings_

# get factor scores
factorScores = fiveFactors.transform(crewsCup)
loadings = pd.DataFrame(loadings, columns=["Factor 1", "Factor 2", "Factor 3", "Factor 4", "Factor 5"], index=crewsCup.columns)
round(loadings, 3)

# group variables by factors > 0.7 loading score are good  
factor1 = crewsCup[["f1", "f2", "f3", "h1", "h2", "h3", "e1", "e2", "e3", "classes"]]
factor2 = crewsCup[["n1", "n2", "n3"]]
factor3 = crewsCup[["origination", "classes", "contribution"]]
factor4 = crewsCup[["a1", "a2", "a3"]]
factor5 = crewsCup[["f1", "f2", "f3", "csat"]]

# calculate Cronbach's Alpha for each factor
chronAOne = round(pg.cronbach_alpha(factor1)[0],2)
chronATwo = round(pg.cronbach_alpha(factor2)[0],2)
chronAThree = round(pg.cronbach_alpha(factor3)[0],2)
chronAFour = round(pg.cronbach_alpha(factor4)[0],2)
chronAFive = round(pg.cronbach_alpha(factor5)[0],2)

# Factor 1 --> Convenience (Forced/Habitual Commitment)
# Factor 2 --> Emotional Connection (Affective Commitment)
# Factor 3 --> Ethical Duty (Normative Commitment)

# Add treatment back in
crewsCup["treatment"] = treatmentCol

# Check and calculate scores for each factor based on Cronbach's Alpha
if chronAOne >= 0.7:
    crewsCup["Convenience"] = factor1.mean(axis=1)
if chronATwo >= 0.7:
    crewsCup["Emotional Connection"] = factor2.mean(axis=1)
if chronAThree >= 0.7:
    crewsCup["Ethical Duty"] = factor3.mean(axis=1)
if chronAFour >= 0.7:
    crewsCup["Customer Engagement"] = factor4.mean(axis=1)
if chronAFive >= 0.7:
    crewsCup["Satisfaction"] = factor5.mean(axis=1)

# Group by treatment and calculate mean scores
scores = crewsCup.groupby("treatment")[["Convenience", "Emotional Connection", "Ethical Duty", "Customer Engagement", "Satisfaction"]].mean().reset_index()
scores = round(scores, 3)

# K-Means Clustering
from sklearn.decomposition import PCA
features = crewsCup[["Convenience", "Emotional Connection", "Customer Engagement"]]

scaler = StandardScaler()
scaleFeatures = scaler.fit_transform(features)

inertia = []
cluster_range = range(1, 11)

for k in cluster_range:
    kmeans = KMeans(n_clusters=k, random_state=42)
    kmeans.fit(scaleFeatures)
    inertia.append(kmeans.inertia_)

# plotting scree plot 
plt.figure(figsize=(8, 5))
plt.plot(cluster_range, inertia, marker="o")
plt.xlabel("Number of Clusters")
plt.ylabel("Inertia")
plt.show()`,
  },
  {
    id: 10,
    slug: "ghanaian-day-names",
    title: "Ghanaian Day Names",
    description:
      "Interactive infographic exploring the Akan tradition of day naming in Ghana, featuring ethnic demographics and a day name finder tool.",
    fullDescription: `With many ways of naming babies, one common way that runs through all the tribes in Ghana is day naming. Day naming is where a child is given the day name corresponding to the day of the week he or she is born. By default, everybody has one – though the name may not necessarily appear on official documents such as Birth Certificates and Passports.

In Akan, which is the largest ethnicity in Ghana, the days of the week from Sunday to Saturday are: Kwasiada (Sunday), Ɛdwoada (Monday), Ɛbenada (Tuesday), Wukuada (Wednesday), Yawoada (Thursday), Efiada (Friday), and Memeneda (Saturday).

Ghana Constitutes:
47.5% of the people in Ghana are from the Akan Ethnicity. The other ethnicities include: 17% Dagbani, 14% Ewe, 7% Ga-Adangbe, 6% Gurma, 4% Guan, 2.5% Gurunsi, 1% Bissa.

The people of Akan have different dialects which includes but not limited to the Akuapem, Akwamu, Akyem, Bono, Agona, Wassa, Fante, Kwahu, Ahanta and Asante.

The icons shown are called Adinkra. They are symbols used by the people of Akan that represent concepts or aphorisms. Adinkra are used extensively in fabrics, logos and pottery.

Data source: thediasporacollective, worldpopulationreview, Creo(Ghanaba), Wikipedia
Icons: Noun Project`,
    category: ["Data Viz 4 Fun", "Tableau"],
    image: ghanaianDayNamesImg,
    externalLink:
      "https://public.tableau.com/app/profile/maureen.dzifa.awumee.quist/viz/Whatisyourdayname/Whatisyourdayname",
    icon: Calendar,
    tools: ["Tableau", "Cultural Research", "Infographic Design"],
    year: "2021",
  },
  {
    id: 11,
    slug: "cyclistic-bike-share",
    title: "Cyclistic Bike-Share Analysis",
    description:
      "Google Data Analytics Capstone project analyzing 4 million+ bike rides to understand differences between casual users and annual members.",
    fullDescription: `How Does a Bike-Share Navigate Speedy Success? This visualization explores the difference between a Cyclistic member and a regular user across the previous 12 months in Chicago.

Key Findings:
4,073,561 rides taken from June 2020 to May 2021
58% rides taken by members
42% rides taken by Casual users

Insights:
- Saturdays and Sundays are the weekend and people might take bike rides for leisure. It can be seen that as the week progresses into the weekend the number of rides grows.
- Casual users tend to take more bike rides as compared to members on the weekends and less on the weekdays.
- The peak of bike rides are around the summer months with August recording the highest bike trips of 622,361. 332,700 rides from members and 289,661 rides from casual users.
- Average Ride Time: Total 00:24:14, Casual Users 00:41:18, Members 00:11:50

Google Data Analytics Capstone | Track: 1 | Data: Motivate
Source: Coursera | Shapefile: Chicago Data Portal`,
    category: "Tableau",
    image: cyclisticRidesImg,
    externalLink: "https://public.tableau.com/app/profile/maureen.dzifa.awumee.quist/viz/CyclisticRides/CYCLISTICRIDES",
    icon: Bike,
    tools: ["Tableau", "Google Data Analytics", "Data Analysis"],
    blogSlug: "cyclistic-bike-share-analysis",
    year: "2021",
    atAGlance: {
      stats: [
        { value: "4.07M", label: "rides, June 2020 to May 2021" },
        { value: "58%", label: "of rides taken by members" },
        { value: "41 vs 12 min", label: "average ride, casual vs member" },
      ],
      shows:
        "Casual riders ride more at weekends and for over three times as long, while members ride shorter trips through the week. Rides peak in summer, with August the busiest month at 622,361.",
    },
  },
  {
    id: 12,
    slug: "will-smith-filmography",
    title: "Will Smith's Filmography",
    description:
      "Interactive timeline visualization of Will Smith's career from 1990-2020, featuring movies and television appearances with toggle functionality.",
    fullDescription: `Willard Carrol Smith Jr. popularly known as Will Smith or Fresh Prince is an American actor, producer and rapper. He was born on September 25, 1968 and has been active in the occupation since 1986. In April 2007, Newsweek called him "the most powerful actor in Hollywood". Having his breakthrough when he played a fictionalized version of himself in the famous 1990s television sitcom The Fresh Prince of Bel-Air (binged watched over two times) which he served as an executive producer on 24 episodes of the series.

Timeline Highlights:
- 1990: Fresh Prince of Bel-Air debut
- 1996: Last Season of Fresh Prince of Bel-Air aired
- Career spanning from 1990 to 2020

The visualization features an interactive timeline where users can click on the years for more information, with a toggle between Movies and Television appearances.

Design: @dzidzi_quist / Data Source: Wikipedia`,
    category: ["Data Viz 4 Fun", "Tableau"],
    image: willSmithImg,
    externalLink:
      "https://public.tableau.com/app/profile/maureen.dzifa.awumee.quist/viz/WillSmithsFilmography/WillSmith",
    icon: Tv,
    tools: ["Tableau", "Wikipedia Data", "Timeline Design"],
    year: "2021",
  },
  {
    id: 13,
    slug: "street-names-accra",
    title: "Street Name Suffixes of Central Accra",
    description:
      "Geographic visualization mapping street name suffixes across Central Accra, revealing urban naming patterns and road classifications.",
    fullDescription: `This visualization explores the street name suffixes found in Central Accra, Ghana. Using geographic data from Open Street Map combined with Python, QGIS, and Tableau, the project reveals patterns in how streets are named across the city.

Street Name Suffixes Distribution:
- Unknown: 51.78%
- Road: 13.69%
- Avenue: 9.89%
- Street: 9.06%
- Central: 3.17%
- Close: 2.92%
- Lane: 2.24%
- Roundabout: 1.22%
- Link: 1.17%
- Crescent: 0.97%
- Drive: 0.93%
- Highway: 0.83%
- And various others including Agbogbloshie, Circle, East, Extension, Interchange, Loop, Oyeo, and Volta

The map displays the building footprints alongside the road network, color-coded by suffix type, providing insights into Accra's urban development and street naming conventions.

Data Source: Open Street Map
Tools: Python, QGIS, Tableau`,
    category: "Tableau",
    image: streetNamesAccraImg,
    externalLink:
      "https://public.tableau.com/app/profile/maureen.dzifa.awumee.quist/viz/MAPLAYERSOFSOMEPARTOFCENTRALACCRA/STREETNAMESSUFFIXES",
    icon: Map,
    tools: ["Tableau", "Python", "QGIS", "Open Street Map"],
    year: "2022",
    atAGlance: {
      stats: [
        { value: "51.78%", label: "of streets have no known suffix" },
        { value: "13.69%", label: "are a Road, the top named suffix" },
        { value: "9.89%", label: "are an Avenue" },
      ],
      shows:
        "Over half of Central Accra's streets have no recorded suffix in Open Street Map. Among those that do, Road leads, followed by Avenue and Street.",
    },
  },
  {
    id: 14,
    slug: "injustice-2-characters",
    title: "Injustice 2: Character Analysis",
    description:
      "Interactive visualization of Injustice 2 game characters featuring stats comparison, character selection, and superhero/villain classification.",
    fullDescription: `Injustice 2 is the super-powered sequel to the hit game Injustice: Gods Among Us that allows players to build and power up the ultimate version of their favorite DC characters. Featuring a massive selection of DC Super Heroes and Super-Villains.

What's Your Fate?!! Select Your Character

The visualization features:
- Character Selection: Interactive circular character selector with all playable characters
- Superhero vs Villain Classification: Toggle between heroes and villains
- Sorting Options: Alphabetical sorting available
- Character Stats: Radar chart displaying Defense, Strength, Ability, and Health stats for each selected character
- Character Descriptions: Detailed backstory for each character

Example - Batman:
"There are lines we don't cross. Even after he's been exposed to the world as Batman, Bruce Wayne keeps his vow to avenge his parents' death by fighting for justice. He refuses to execute his enemies, believing that once he crosses that line, he's no better than the cowards he battles."

#GamesNightViz
Data Source: RankedBoost | Injustice.com
Icons: Injustice.fandom
Radar Tutorial: Cj Mayes
Radial Tutorial: Lindsay Betzendahl`,
    category: ["Data Viz 4 Fun", "Tableau"],
    image: injustice2Img,
    externalLink:
      "https://public.tableau.com/views/INJUSTICE2/INJUSTICE2?:language=en-US&:sid=&:redirect=auth&:display_count=n&:origin=viz_share_link",
    icon: Gamepad2,
    tools: ["Tableau", "Game Data", "Radar Charts", "Interactive Design"],
    year: "2022",
  },
  {
    id: 15,
    slug: "ghana-2016-elections",
    title: "Is Ghana A Two Party State?",
    description:
      "Deep dive into Ghana's 2016 Presidential Election with voter statistics, regional analysis, and constituency-level results visualization.",
    fullDescription: `Politics of Ghana takes place in a framework of a presidential representative democratic republic, whereby the President of Ghana is both head of state and head of government, and of a multi-party system. In past elections years, although the country has several political parties, the trend has been seen that most citizens prefer to either vote for the New Patriotic Party (NPP) or the National Democratic Congress (NDC).

2016 Presidential Election:
- NPP (Nana A. Akuffo-Addo): 53.72%
- NDC (John Dramani Mahama): 44.53%
- Others: 1.74%

Voters' Statistics:
- Registered Voters: 15,639,690
- Ballots Cast: 10,881,083
- Valid Votes: 10,713,734
- Rejected Ballots: 167,349

69.57% of registered voters in 2016 exercised their right to vote in Ghana. Out of which 10,881,083 casted ballots, 98% were rendered valid.

The visualization includes:
- Regional map view with constituency filtering
- Constituency-level results with percentage breakdown
- Winner analysis by region (e.g., Ashanti Region: Winner Nana A. Akuffo-Addo, Percent Win 75.98%)

Design: Maureen Dzifa Quist | Icons: Flaticons`,
    category: "Tableau",
    image: ghana2016ElectionsImg,
    externalLink:
      "https://public.tableau.com/app/profile/maureen.dzifa.awumee.quist/viz/2016PresidentialElectionV2/2016Eelections",
    icon: Vote,
    tools: ["Tableau", "Electoral Data", "Geographic Mapping", "Mapbox"],
    year: "2020",
    atAGlance: {
      stats: [
        { value: "53.72%", label: "NPP (Akuffo-Addo)" },
        { value: "44.53%", label: "NDC (Mahama)" },
        { value: "69.57%", label: "of registered voters voted" },
        { value: "98%", label: "of ballots cast were valid" },
      ],
      shows:
        "The two main parties took over 98% of the vote, leaving 1.74% for everyone else. That answers the title question: in practice, Ghana votes as a two-party state.",
    },
  },
  {
    id: 16,
    slug: "african-writers-books",
    title: "The Read: Books by African Writers",
    description:
      "A bookshelf visualization of books by African writers, with reading status, book dimensions and author information.",
    fullDescription: `Going back to reading has been somewhat of an experience. Although I do not read frequently or as much as I want to, I have found that my love for greek mythology still holds but I have discovered a new love for reading books by African Writers.

How To Read:
Book colour may not be accurate since there may exist different book covers. This is my view of the colors.
Note: A book may have different publishers, publishing dates and may have different book dimensions and pages.

Colour of Bookmark:
1. Read (completed)
2. Reading (in progress)
3. Yet to (on the list)

Sorting:
Books are sorted by reading status and in alphabetical order and not ranked in terms of favorite. The view below is a bar chart of the height and the size by pages of the books. Note: the actual book dimension is in inches.

Featured Books Include:
Maame, You made a fool of death with your beauty, Yinka where is your huzband?, A Broken People's Playlist, Home Going, Honey & Spice, Love in color, Nearly all the men in Lagos are Mad, On rotation, Rootless, Small Worlds, The List, Wahala, and many more.

Made by Dzifa Quist
Data: Wikipedia | Goodreads | Amazon
Inspiration: Adedamola (Damola) Ladipo
Ubuntu - I am because you are`,
    category: ["Data Viz 4 Fun", "Tableau"],
    image: africanWritersBooksImg,
    externalLink:
      "https://public.tableau.com/views/AfricanWriters-BooksDraft/AFRICANWRITERS-BOOKS?:language=en-US&:sid=&:redirect=auth&:display_count=n&:origin=viz_share_link",
    icon: BookOpen,
    tools: ["Tableau", "Creative Design", "Book Data"],
    year: "2023",
  },
  {
    id: 17,
    slug: "hr-dashboard",
    title: "Human Resource Dashboard",
    description:
      "Executive HR analytics dashboard featuring employee demographics, location distribution, diversity metrics, and department summaries.",
    fullDescription: `RWFD 2020 Employee Statistics Dashboard - A comprehensive human resource analytics solution providing insights into workforce composition and distribution.

Key Metrics:
- Number of Employees: 1,012
- Number of Active Employees: 1,009
- Average Age: 37
- Average Tenure: 1 year

Employees by Location:
- Ohio: 826 (Headquarters)
- Indiana: 38
- Pennsylvania: 38
- Illinois: 35
- Michigan: 34
- Kentucky: 25
- Wisconsin: 16

With options to filter by All, Headquarters, and Remote workers.

Diversity Metrics:
Gender Distribution:
- Male: 525
- Female: 463
- Non-Conforming: 24

Race Distribution:
- White: 286
- Two or More Races: 189
- Black or African American: 186
- Asian: 140
- Hispanic or Latino: 106
- American Indian or Alaska Native: 56
- Native Hawaiian or Other Pacific Islander: 49

Age Distribution: Visualized across age groups from 20-55+

The dashboard includes navigation for Human Resource overview, Employee Directory, and Department Summary views.`,
    category: "Tableau",
    image: hrDashboardImg,
    externalLink:
      "https://public.tableau.com/views/HumanResource-RealWorldFakeDataV_2/HumanResourceDashboard?:language=en-US&:sid=&:redirect=auth&:display_count=n&:origin=viz_share_link",
    icon: Building2,
    tools: ["Tableau", "HR Analytics", "Business Intelligence"],
    year: "2021",
    atAGlance: {
      stats: [
        { value: "1,012", label: "employees" },
        { value: "826", label: "based at the Ohio headquarters" },
        { value: "37", label: "average age" },
        { value: "1 yr", label: "average tenure" },
      ],
      shows:
        "Most of the workforce works from the Ohio headquarters, with the rest spread across six states. Men slightly outnumber women (525 to 463), and 24 employees identify as non-conforming.",
    },
  },
  {
    id: 18,
    slug: "bob-marley-tribute",
    title: "My Cousin's Love for Bob Marley",
    description:
      "Personal data visualization tribute exploring a cousin's love for Bob Marley, featuring favorite songs from the Legend album with popularity scores.",
    fullDescription: `Audrey's love for Bob Marley is very fascinating. Apart from she sharing the same birthday with Bob, she is a lover of most of his songs for a myriad of reasons.

She adores his positive VIBRATIONS and loves the fact that Bob's words are quite deep and they reflect things happening in today's world.

As popular as Bob Marley is, his song three little birds speaks to a lot of people. Great to ease ANXIETY and STRESS.

Each bird represents her top favourite songs. Each box represents the songs in her favourite album, LEGEND and the size its popularity.

About Bob Marley:
Born on February 6, 1945 in Jamaica, Robert Nesta Marley was considered one of the pioneers of reggae. His songs still live on as we enjoy the beautiful impactful words he shared with the world.

The visualization features:
- Portrait illustration of Bob Marley
- Interactive song boxes from the Legend album
- Popularity score visualization
- Bird motifs representing top 3 favorite songs

Enjoy Bob Marley's songs as Audrey enjoys them.

Design: @dzidzi_quist`,
    category: ["Data Viz 4 Fun", "Tableau"],
    image: bobMarleyTributeImg,
    externalLink:
      "https://public.tableau.com/views/BobMarley/BobMarley?:language=en-US&:sid=&:redirect=auth&:display_count=n&:origin=viz_share_link",
    icon: Heart,
    tools: ["Tableau", "Personal Data", "Creative Design", "Music Data"],
    year: "2022",
  },
  {
    id: 19,
    slug: "inukki",
    title: "Inukki",
    description:
      "Your digital closet and style assistant.",
    fullDescription: `Inukki helps you organize your wardrobe, plan outfits, track what you wear, and receive personalized style recommendations, all from your browser.

It is intentionally built as a mobile-first Progressive Web App (PWA) and installed directly to your home screen for a native-like experience.

Originally prototyped in Lovable, the project was later migrated into a fully self-managed codebase developed using Claude Code, where I continue to use vibe coding within a structured, production-grade architecture and deploy via Vercel.`,
    category: ["Product", "Consumer Research"],
    image: inukkiImg,
    externalLink: "https://inukki.vercel.app/",
    icon: Shirt,
    tools: ["React 18", "TypeScript", "Vite", "Tailwind CSS", "shadcn/ui", "Framer Motion", "TanStack React Query", "Supabase", "Google Gemini", "Vercel", "Vitest", "PWA", "GitHub"],
    year: "2026",
    customCaseStudy: true,
    hidden: true,
  },
  {
    id: 20,
    slug: "brickdex",
    title: "BrickDex",
    description:
      "A LEGO rebuild assistant that maps every piece back to its bag so you can sort loose bricks and follow the instructions step by step.",
    fullDescription: `BrickDex was born out of a very real frustration: a beloved LEGO set knocked off the table, hundreds of pieces scattered across the floor, with no way to tell which brick belonged to which bag. Hours of flipping through the instruction booklet and squinting at tiny part images followed. That moment of chaos inspired this tool: a simple way to map every piece back to its bag, so you can rebuild with confidence and skip the sorting headache.

Enter any LEGO set number and BrickDex shows you every bag and its pieces, letting you sort your loose bricks and follow the builder's guide step by step. It pulls set and part data from Rebrickable and instruction booklet data from Brickset, two independent LEGO fan databases.

The app features a clean, minimal interface with theme customization, dark mode support, and a responsive layout that works on both desktop and mobile. Built entirely using Claude Code and deployed via Vercel.`,
    category: "Product",
    image: brickdexImg,
    externalLink: "https://brick-dex.vercel.app",
    icon: Building2,
    tools: ["React", "TypeScript", "Tailwind CSS", "Claude Code", "Vercel", "Rebrickable API", "Brickset API"],
    year: "2026",
    hidden: true,
  },
  {
    id: 21,
    slug: "reelfeel",
    title: "ReelFeel",
    description:
      "A film and TV diary that logs how a watch made you feel, and rates TV an episode at a time. Built end to end with an agent.",
    imageCredit: "Posters from TMDB. Not endorsed by TMDB.",
    impact: "My first full app built with an agent: from a friend's wish list to an iPhone app on internal TestFlight.",
    atAGlance: {
      stats: [
        { value: "35", label: "feelings to tag a watch with, in 8 groups" },
        { value: "1", label: "rating for each TV episode" },
        { value: "16", label: "iPhone builds so far" },
      ],
    },
    fullDescription: `The problem:
A friend described two things his movie app couldn't do. He wanted to react to a film with how it actually made him feel. And he wanted to rate each episode of a season on its own, because one great episode and one that loses you shouldn't share a score.

I had a second question of my own. ReelFeel was my first full app built with an agent, and I wanted to know: with an agent, could I take an app all the way from the data model to a phone app, a backend and a release build?

What I decided:
- Each entry can carry feelings as well as stars. Alongside the date, 0 to 5 stars, a written review and a rewatch flag, you can tag it with any of 35 feelings in eight groups (Happy, Sad, Neutral, Surprised, Interested, Afraid, Disgusted, Angry). On the profile, "What Moves You" ranks the feelings you felt most, so after a year you can see it: mostly Neutral, often Tearful, In love four times.
- TV gets logged by episode. Each entry has a season and episode number, so an episode that wrecked you gets its own rating and its own feelings.
- There are no followers or feeds. My friend already had plenty of social apps, and I didn't want ReelFeel to become another one to doom scroll. A movie diary should feel clean, and only you see yours.
- The app itself only runs on your phone. reelfeel.me is just there to tell people about it.

ReelFeel didn't start as an iPhone app. On March 30 it was a web app called MovieRater. Within a week I moved it to an iPhone app on Supabase and took out the social features. It was called SceneIT for a month before it became ReelFeel in May.`,
    iterations: {
      title: "How the design changed",
      intro: "In July I did a polish pass on the whole app: the hard borders and blocky shadows went, and soft shadows, floating filter pills and a glass tab bar came in. These are real screenshots from before and after.",
      steps: [
        { image: reelfeelDiscoverJune, label: "Discover, June", caption: "Rails of posters for Now Playing, Trending This Week and Popular TV Shows." },
        { image: reelfeelDiscoverLater, label: "Discover, later", caption: "A carousel at the top, genre filters, and For You picks that say why they're there (\"Because you liked…\")." },
        { image: reelfeelDiaryJune, label: "Diary, June", caption: "Separate buttons for the grid view and + Log, with a row of filter buttons (newest, oldest, highest rated) above the entries." },
        { image: reelfeelImg, label: "Diary, later", caption: "View, sort, filter and + Log now sit together in one rounded toolbar, and the row of filter buttons is gone. Feelings show as chips with their emoji, and rewatches get a label." },
      ],
    },
    afterIterations: `The build:
Claude Code wrote ReelFeel in Expo and React Native, on Supabase with Row Level Security, so a user can only ever read and write their own rows. TMDB supplies the film and TV details. I made the product and design calls and decided what shipped.

The rest of the app:
- Discover and Search: TMDB search, and recommendations weighted by what you loved most
- Diary and Library: every watch logged, with an activity calendar, a share sheet for each entry and running stats
- Watchlist: saved titles, with unreleased ones marked as coming soon and cleared once you log a watch
- Profile: totals, watch time, a logging streak, and light, dark or system appearance
- A Home Screen widget in three sizes, and an optional Ticket Stub style alongside the Classic look

Builds go out through EAS Build, and since October a GitHub workflow sends each new build to TestFlight.

Where it is now:
ReelFeel is on internal TestFlight, on its 16th build.

A note on the posters:
All film and TV posters, titles and details in ReelFeel and on this page come from the TMDB API. I don't own them. They belong to their studios and rights holders. This product uses the TMDB API but is not endorsed or certified by TMDB.`,
    features: {
      title: "Other features",
      steps: [
        { image: reelfeelDetail, label: "A title's page", caption: "Where to watch it, with Buy Tickets for films in theatres and a date for when it comes to streaming, plus your own entries for it." },
        { image: reelfeelSearch, label: "Search", caption: "Picks for You sit under the search box, each one showing the title you loved that led to it." },
        { image: reelfeelWatchlist, label: "Watchlist", caption: "Saved titles, with a count of how many are still coming soon. Tap + Log once you've watched one." },
        { image: reelfeelDiaryGrid, label: "Diary as a grid", caption: "The same diary as a wall of posters, each with your rating on it." },
        { image: reelfeelProfile, label: "Profile", caption: "What Moves You ranks the feelings you've tagged most, next to your totals and streak." },
      ],
    },
    category: ["Product", "AI Building", "Consumer Research"],
    image: reelfeelImg,
    externalLink: "https://reelfeel.me",
    ctaLabel: "Visit reelfeel.me",
    demo: { src: "/reelfeel-demo/", poster: "/blog/reelfeel-demo-poster.jpg", note: "Sample films and shows. Your own account, real TMDB search and the home screen widget only work in the iPhone app." },
    icon: Clapperboard,
    tools: ["React Native", "Expo Router", "Supabase", "PostgreSQL", "Row Level Security", "TMDB API", "EAS Build", "TestFlight"],
    year: "2026",
  },
  {
    id: 22,
    slug: "thyve",
    title: "Thyve",
    description:
      "An iOS health companion I built for myself while managing my own thyroid on PTU. Readiness, labs, food, movement and cycle in one place, with an AI that already knows the numbers.",
    impact: "Designed for one patient. I know her very well.",
    fullDescription: `The problem:
I built Thyve for myself, while managing my own thyroid. Graves disease on PTU means labs on a schedule, a medication you can't miss, food that interacts with the condition, and energy that changes from day to day. All of that was spread across a patient portal, a notes app, a pill reminder and a cycle tracker that know nothing about each other.

What I decided:
- One app for all of it, split into Today, Labs, Food, Move, Cycle and Ask.
- An AI that already knows the numbers. When I ask a question, the condition, medication, latest labs, readiness and cycle phase are put together on the phone and sent with it, so I never re-explain myself.
- Movement follows the cycle. The workout suggested each day depends on where you are in your cycle. A general fitness app wouldn't do that, but with a thyroid condition it really helps.
- Food I actually eat. The food list has Ghanaian staples like tilapia (Nkran fish) alongside salmon and eggs, with iodine and selenium tracked against targets for hyperthyroidism.
- No servers, accounts or sync. Records stay on the phone, Apple Health is read-only, and a question to the AI only takes the context I leave switched on.

How the design changed:
- April: I started from a wireframe and had the first version built as 23 SwiftUI screens, plus a clickable HTML preview so I could walk through every screen on my iPad.
- May: I rebuilt it in Expo and React Native and wired in the real parts: Apple Health, the Claude API, lab scanning with the camera, and reminders for doses and lab draws. It was cream and terracotta with handwritten type.
- November: a redesign. A daily food, water and weight guide now sits on top of the thyroid tracker. Every screen shares one bright, rounded look in light and dark mode, the colours were raised to WCAG AA contrast, and Today got calmer (badges moved into Settings).`,
    afterIterations: `The build:
Claude Code wrote Thyve. I designed it and decided what it should and shouldn't do. The six areas:
- Today: a Next dose card, small water and calorie tiles, a short to-do list, and two Health rows for readiness (from Apple Health) and the latest labs. Water, weight and medication each open their own screen, and Medication keeps the dose history with one reminder per dose
- Labs: a plain-English headline on the current panel, then each thyroid marker on a reference-range bar, expandable into what the number means
- Food: calories and protein, iodine and selenium, one meal list, recipes and a food guide
- Move: a month heatmap by session intensity, with suggestions based on cycle phase
- Cycle: a calendar across the menstrual, follicular, ovulation and luteal phases, daily logging, and predictions for the next phase
- Ask: the Claude API companion, with the switches in Settings for what it can see

Where it is now:
I'm fixing some bugs, so Thyve is in development and not in daily use yet.`,
    category: ["Product", "AI Building"],
    image: thyveImg,
    externalLink: "#",
    icon: Activity,
    tools: ["React Native", "Expo", "Expo Router", "TypeScript", "HealthKit", "Claude API", "EAS Build", "TestFlight"],
    year: "2026",
  },
  {
    id: 23,
    slug: "plantfam",
    title: "PlantFam",
    description:
      "An iPhone plant app where care is a quick soil check, plants have moods, and every cutting keeps its family tree. I set the research questions, designed it and directed the AI that built it.",
    impact: "From research report to a TestFlight build I use every day.",
    atAGlance: {
      stats: [
        { value: "217", label: "plants in the catalogue" },
        { value: "2,100+", label: "plant facts tied to a source" },
        { value: "62", label: "care situations tested on every change" },
      ],
    },
    fullDescription: `The problem:
My windowsill is a small jungle 🌱: houseplants, cherry tomatoes, peppers and spring onions. The plant apps I tried reminded me to water on a calendar. UConn Extension calls watering problems "perhaps the number one cause" of houseplant deaths, and Illinois Extension says to water plants when they need it, not by the calendar.

The big apps (Planta, PictureThis, Greg) also charge $30 to $48 a year, and their App Store reviews keep coming back to the same three things: paywalls, wrong photo IDs and schedules that overwater. And if you take cuttings, nothing keeps track of which plant they came from. Collectors use Notion templates for that.

So the first user was me: someone with houseplants and edibles on the same windowsill, who takes cuttings and doesn't want to pay a subscription for reminders.

What I decided:
Before any design, I had AI put together a research report from extension services, App Store listings and reviews. Then I made the big calls:
- The soil check is the main action. You feel the soil and tap Dry, Damp or Soggy. Skipping a watering when the soil is still damp counts as much as watering, so the app never rewards overwatering.
- Seasons come from where you live. Type in your city and PlantFam spaces out checks in a dark Seattle winter, or shortens them in a hot dry season.
- Plants have moods but never guilt-trip you. No crying faces or "you forgot me", and the faces can be turned off.
- Cuttings keep their family tree (Offshoots).
- No AI chatbot giving care advice. Every tip comes from checked data and simple rules, so a wilting plant gets "check the soil first", never "water now".
- Free, with no account and no in-app purchases. Plants stay on the phone.

The care loop:
1. Once a day at most, PlantFam sends one reminder, and only if a plant is due a check.
2. You feel the soil and tap Dry, Damp or Soggy. Plants in water or LECA get Low or Plenty instead.
3. Dry means water it, and the next check comes after that plant's full rhythm. Damp means skip it ("Good call, skipping. +1 smart skip") and peek again in 2 days. Soggy means skip it too, look out for gnats, and check again in 4 days.
4. Every answer tunes that plant's own rhythm. Damp and Soggy stretch it more than Dry shortens it, so PlantFam errs on the side of waiting.
5. The rhythm starts from the kind of plant, then adjusts for its light, pot, soil mix and the season where you live, anywhere from 1 to 45 days.
6. Your streak counts weeks when no plant was left waiting for a check, never days watered, and smart skips earn their own milestones.`,
    iterations: {
      title: "How the Today screen changed",
      intro: "Today is where the soil check happens, so it changed the most. These are screenshots of it from the iPhone app over two months.",
      steps: [
        {
          image: plantfamTodayOct,
          label: "October 16",
          caption: "An early build. Each plant has three buttons that say what they mean (Dry: water it, Damp or Soggy: skip), with a \"How do I check?\" tip. Plants in water, like Bamboo, get Low or Plenty instead.",
        },
        {
          image: plantfamTodayNov,
          label: "November 10",
          caption: "\"Skip\" became \"no water\". You can also swipe a plant for Later, Damp or Watered, and each plant says when it was last checked.",
        },
        {
          image: plantfamTodayDec,
          label: "December 10",
          caption: "The app today, mid-round. Each plant remembers your last answer (\"Was damp 3 days ago, peek again?\"), and the buddies' faces show who might be thirsty. Below the plants are the season note, this week's grow patch tip and Away mode.",
        },
        {
          image: plantfamTodayDecDone,
          label: "Round done",
          caption: "Once every plant is checked, Today shows the plants coming up next, with how many days until each one's check.",
        },
      ],
    },
    afterIterations: `The build:
I didn't write PlantFam's code. Claude Code wrote it in Expo and React Native. Codex designed the plant buddies and the rest of the art, cross-checked the plant knowledge and the steps for taking cuttings, and reviews every pull request, so two different models check each other's work. My job was the brief, the design calls, the architecture decisions once AI had laid out the options, and the final say on what ships.

Because wrong plant advice can kill a plant (or tell you a toxic plant is safe for your cat), most of the work went into checking:
- Every fact behind the plant doctor, the potting mixes and the guides for taking cuttings is tied to a source page from an approved list of 30 sites, mostly university extension services and the RHS.
- 62 real plant situations run on every change. A drooping pothos in soggy soil must never be told it's thirsty.
- Separate AI agents research, fact-check and safety-check new plant knowledge, and I review it before it goes out.

New plants and checked knowledge reach phones as over-the-air updates. Code changes wait for my OK, and new builds go through TestFlight.

Where it is now:
Nobody else has tested PlantFam yet. I built it mainly for me, and I use it every day for my own windowsill. But I built it as a product other people could pick up too:
- Plants in water or LECA get their own check too.
- A demo fam lets you look around before adding your own plants.
- You can suggest a plant or report a bug from inside the app.

One day I'd love to put it on the App Store.`,
    features: {
      title: "Other features",
      steps: [
        { image: plantfamJungle, label: "My jungle", caption: "All your plants in one place, filtered by who needs a check, what's rooting and what's edible." },
        { image: plantfamTommy, label: "A plant's page", caption: "Tommy the cherry tomato: where it is in its life from Sow to Done, buttons for care, cuttings and \"Something wrong?\", and a photo diary." },
        { image: plantfamDoctor, label: "Plant doctor", caption: "Tap what you see, and PlantFam uses the plant's own care history to work out what to check first." },
        { image: plantfamGrowPatch, label: "Grow patch", caption: "The week's weather for your city and this month's jobs for your edibles, like switching to a tomato feed once fruit is swelling." },
        { image: plantfamOffshoots, label: "Offshoots", caption: "Every cutting keeps its family tree, including the baby plants you've given away." },
        { image: plantfamGreenThumb, label: "Your green thumb", caption: "Weeks growing, checks, smart skips and milestones. Skipping a watering when the soil is still damp earns credit too." },
      ],
    },
    category: ["Product", "AI Building"],
    image: plantfamImg,
    externalLink: "#",
    blogSlug: "how-i-built-plantfam-with-ai",
    demo: { src: "/plantfam-demo/", poster: "/blog/plantfam-demo-poster.jpg", note: "Sample plants. The camera, reminders and iCloud backups only work in the iPhone app." },
    icon: Sprout,
    tools: ["React Native", "Expo", "Expo Router", "TypeScript", "Zustand", "iCloud", "Open-Meteo", "Pl@ntNet", "Claude Code", "Codex", "EAS Update", "TestFlight"],
    year: "2026",
  },
];

// Newest first: by year, then by id (a higher id was added later) within the same year.
const byYearDesc = (a: Project, b: Project) => parseInt(b.year) - parseInt(a.year) || b.id - a.id;

/**
 * Every project in the portfolio, archived ones included. Use this only for
 * slug lookups so archived case studies stay reachable by direct URL.
 */
export const allProjects: Project[] = [...unsortedProjects].sort(byYearDesc);

/** Projects that render in listings. Anything marked `hidden` is filtered out. */
export const projects: Project[] = allProjects.filter((p) => !p.hidden);

export const categories = ["All", "Tableau", "Python", "Data Viz 4 Fun", "Consumer Research", "Product", "AI Building"];

export const categoryIcons: Record<string, typeof BarChart2> = {
  Tableau: BarChart2,
  Python: Code,
  "Data Viz 4 Fun": BarChart2,
};

/**
 * Label for a project's call-to-action button. Prefers an explicit `ctaLabel`,
 * otherwise infers one from where the link points.
 */
export const getCtaLabel = (project: Project): string => {
  if (project.ctaLabel) return project.ctaLabel;
  const link = project.externalLink ?? "";
  if (link.includes("apps.apple.com")) return "View on the App Store";
  if (link.includes("play.google.com")) return "View on Google Play";
  if (link.includes("github.com")) return "View on GitHub";
  if (link.includes("public.tableau.com")) return "View on Tableau Public";
  if (link.includes("lovable.app") || link.includes("vercel.app")) return "View App";
  return "View Project";
};

export const getProjectBySlug = (slug: string): Project | undefined => {
  return allProjects.find((p) => p.slug === slug);
};
