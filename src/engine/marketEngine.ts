import {
  BrpPortfolioState,
  CspFleetNodePool,
  DifficultyConfig,
  DifficultyLevel,
  EpexBid,
  GridNodeId,
  GopacsRequest,
  HemsBlockSchedule,
  HemsSimulatedBlockResult,
  HistoricalDayPerformance,
  IntradayOrder,
  MultiplayerPreset,
  MultiplayerSeat,
  PlayerRole,
  RegionalNodeState,
  RegulationState,
  RetailContractOffer,
  RetailContractType,
  RoundSettlementSummary,
  SupplierState,
  TimeBlockInfo,
  TsoReserveState,
  WeatherScenario,
} from '../types/game';

/**
 * Section 1.2: Micro-to-Macro Scaling Multiplier (M_scale = 2,500 identical smart homes per End User cluster)
 * P_Grid_Node_Impact(MW) = (P_Household(kW) * 2500) / 1000
 */
export const M_SCALE_HOUSEHOLDS = 2500;

export function householdKwToClusterMw(householdKw: number): number {
  return Number(((householdKw * M_SCALE_HOUSEHOLDS) / 1000).toFixed(1));
}

export const DIFFICULTY_CONFIGS: Record<DifficultyLevel, DifficultyConfig> = {
  1: {
    level: 1,
    name: 'Level 1: Starter / Trainee',
    subtitle: 'Easy — Basic Price & Load Shifting',
    targetAudience: 'New learners, students & onboarding employees',
    timeBlocksCount: 4,
    weatherUncertaintyPct: 0,
    skipPhase3IntradayGopacs: true,
    allowRegeltoestand2: false,
    coachHintsEnabled: true,
    unplannedOutagesEnabled: false,
    description:
      '4 Time Blocks per Day (Night, Morning, Afternoon, Evening), 0% weather forecast error, skips Phase 3 (Intraday/GOPACS), single imbalance price, and live Smart Assistant Coach Hints.',
  },
  2: {
    level: 2,
    name: 'Level 2: Practitioner',
    subtitle: 'Intermediate — Forecasting & Grid Congestion',
    targetAudience: 'Players ready for Dutch netcongestie & forecast errors',
    timeBlocksCount: 8,
    weatherUncertaintyPct: 15,
    skipPhase3IntradayGopacs: false,
    allowRegeltoestand2: false,
    coachHintsEnabled: true,
    unplannedOutagesEnabled: false,
    description:
      '8 Time Blocks (3h each), ±15% weather forecast error between Day-Ahead and Intraday, Phase 3 GOPACS unlocked, Terugleverkosten solar penalties, and 3×25A (17.25 kW) Main Fuse limits.',
  },
  3: {
    level: 3,
    name: 'Level 3: Market Master',
    subtitle: 'Expert — Real-World Dutch Complexity',
    targetAudience: 'Energy professionals, traders & grid engineers',
    timeBlocksCount: 8,
    weatherUncertaintyPct: 25,
    skipPhase3IntradayGopacs: false,
    allowRegeltoestand2: true,
    coachHintsEnabled: false,
    unplannedOutagesEnabled: true,
    description:
      '8 Time Blocks + Real-time 1s Override Sliders, ±25% weather swings + random unplanned plant/cable outages, TenneT Regeltoestand 2 Dual Pricing penalties, FCR/aFRR Reserve Auctions & DSO CBCs.',
  },
};

export const INITIAL_14_SEATS: MultiplayerSeat[] = [
  { seatId: 'TSO_1', role: 'TSO', label: 'TenneT National 380kV', region: 'National Hub', isHuman: false, playerName: 'CPU TenneT Bot', ready: true, kpiScore: 86, netProfitEur: 52000 },
  { seatId: 'DSO_1', role: 'DSO', label: 'Liander DSO (North/East)', region: 'Node 1 & 2', isHuman: false, playerName: 'CPU Liander Bot', ready: true, kpiScore: 79, netProfitEur: 41000 },
  { seatId: 'DSO_2', role: 'DSO', label: 'Stedin/Enexis DSO (West/Port)', region: 'Node 3 & 4', isHuman: false, playerName: 'CPU Stedin Bot', ready: true, kpiScore: 82, netProfitEur: 44500 },
  { seatId: 'BRP_1', role: 'BRP', label: 'NorthSea Offshore Wind BRP', region: 'Node 1 North', isHuman: false, playerName: 'CPU WindTrader Bot', ready: true, kpiScore: 84, netProfitEur: 64500 },
  { seatId: 'BRP_2', role: 'BRP', label: 'Rijnmond CCGT Gas BRP', region: 'Node 4 Port', isHuman: false, playerName: 'CPU GasTrader Bot', ready: true, kpiScore: 77, netProfitEur: 49200 },
  { seatId: 'BRP_3', role: 'BRP', label: 'ZonKracht Solar Aggregator BRP', region: 'Node 2 East', isHuman: false, playerName: 'CPU SolarBRP Bot', ready: true, kpiScore: 75, netProfitEur: 38900 },
  { seatId: 'CSP_1', role: 'CSP', label: 'Sympower VPP Aggregator', region: 'East & North Fleet', isHuman: false, playerName: 'CPU Sympower Bot', ready: true, kpiScore: 83, netProfitEur: 31400 },
  { seatId: 'CSP_2', role: 'CSP', label: 'Dexter Flex VPP Fleet', region: 'West & Port Fleet', isHuman: false, playerName: 'CPU Dexter Bot', ready: true, kpiScore: 80, netProfitEur: 27800 },
  { seatId: 'SUPPLIER_1', role: 'SUPPLIER', label: 'VastZeker Retail BV', region: 'National Retail', isHuman: false, playerName: 'CPU VastZeker Bot', ready: true, kpiScore: 78, netProfitEur: 36500 },
  { seatId: 'SUPPLIER_2', role: 'SUPPLIER', label: 'FlexStroom Dynamic NL', region: 'National Retail', isHuman: false, playerName: 'CPU FlexStroom Bot', ready: true, kpiScore: 81, netProfitEur: 41200 },
  { seatId: 'END_USER_1', role: 'END_USER', label: 'Gelderland Cluster (2,500 Homes)', region: 'Node 2 East', isHuman: true, playerName: 'EndUser_Lisa (You)', ready: false, kpiScore: 88, netProfitEur: 6.2 },
  { seatId: 'END_USER_2', role: 'END_USER', label: 'Brabant Cluster (2,500 Homes)', region: 'Node 2 East', isHuman: false, playerName: 'CPU Brabant Swarm', ready: true, kpiScore: 74, netProfitEur: 3.9 },
  { seatId: 'END_USER_3', role: 'END_USER', label: 'Randstad Cluster (2,500 Homes)', region: 'Node 3 West', isHuman: false, playerName: 'CPU Randstad Swarm', ready: true, kpiScore: 77, netProfitEur: 5.1 },
  { seatId: 'END_USER_4', role: 'END_USER', label: 'Zeeland/Port Cluster (2,500 Homes)', region: 'Node 4 Port', isHuman: false, playerName: 'CPU Zeeland Swarm', ready: true, kpiScore: 79, netProfitEur: 6.2 },
];

export const MULTIPLAYER_PRESETS: MultiplayerPreset[] = [
  {
    id: 'SOLO_1P',
    playerCountLabel: '1 Player (Solo)',
    playerCountNumeric: 1,
    modeName: 'Single-Player vs. 13 CPU Ecosystem',
    humanRolesSummary: 'Any 1 Role (Switchable Anytime)',
    cpuRolesSummary: 'All remaining 13 seats',
    coreDynamic: 'Full sandbox & campaign experience with instant Commit Phase fast-forward.',
    humanSeatIds: ['END_USER_1'],
  },
  {
    id: 'DUO_2P_A',
    playerCountLabel: '2 Players (Opt A)',
    playerCountNumeric: 2,
    modeName: 'Retail & Home Duo (Beginner)',
    humanRolesSummary: '1 End User + 1 Supplier',
    cpuRolesSummary: 'TSO, DSOs, BRPs, CSPs',
    coreDynamic: 'Supplier designs Fixed/Dynamic tariffs & Terugleverkosten; End User reacts by shifting 2,500-home load.',
    humanSeatIds: ['END_USER_1', 'SUPPLIER_1'],
  },
  {
    id: 'DUO_2P_B',
    playerCountLabel: '2 Players (Opt B)',
    playerCountNumeric: 2,
    modeName: 'Trader vs. Grid',
    humanRolesSummary: '1 BRP + 1 DSO',
    cpuRolesSummary: 'TSO, CSPs, Suppliers, End Users',
    coreDynamic: 'BRP trades wholesale power for profit; DSO defends local regional cables from overloading.',
    humanSeatIds: ['BRP_1', 'DSO_1'],
  },
  {
    id: 'TRIANGLE_3P',
    playerCountLabel: '3 Players',
    playerCountNumeric: 3,
    modeName: 'The Congestion Triangle',
    humanRolesSummary: '1 End User + 1 CSP + 1 DSO',
    cpuRolesSummary: 'TSO, BRPs, Suppliers',
    coreDynamic: 'End User owns flexible assets → CSP aggregates them → DSO buys flex on GOPACS to stop blackouts.',
    humanSeatIds: ['END_USER_1', 'CSP_1', 'DSO_1'],
  },
  {
    id: 'CHAIN_4P',
    playerCountLabel: '4 Players',
    playerCountNumeric: 4,
    modeName: 'Commercial Value Chain',
    humanRolesSummary: '1 End User, 1 Supplier, 1 BRP, 1 DSO',
    cpuRolesSummary: 'TSO, CSPs',
    coreDynamic: 'Full chain from wholesale power plant (BRP) to retail contract (Supplier) to smart home (End User) under DSO grid limits.',
    humanSeatIds: ['END_USER_1', 'SUPPLIER_1', 'BRP_1', 'DSO_1'],
  },
  {
    id: 'BALANCING_5P',
    playerCountLabel: '5 Players',
    playerCountNumeric: 5,
    modeName: 'The Balancing Act',
    humanRolesSummary: '1 End User, 1 Supplier, 1 CSP, 1 BRP, 1 DSO',
    cpuRolesSummary: 'TSO',
    coreDynamic: 'Adds active GOPACS congestion trading between CSP and DSO while BRP and Supplier trade wholesale.',
    humanSeatIds: ['END_USER_1', 'SUPPLIER_1', 'CSP_1', 'BRP_1', 'DSO_1'],
  },
  {
    id: 'FULL_6P',
    playerCountLabel: '6 Players',
    playerCountNumeric: 6,
    modeName: 'Full Value Chain (1 of Each)',
    humanRolesSummary: '1 TSO, 1 DSO, 1 BRP, 1 CSP, 1 Supplier, 1 End User',
    cpuRolesSummary: 'Secondary competitors',
    coreDynamic: 'Every single archetype in the Dutch electricity market is controlled by a human! High collaboration and tension.',
    humanSeatIds: ['TSO_1', 'DSO_1', 'BRP_1', 'CSP_1', 'SUPPLIER_1', 'END_USER_1'],
  },
  {
    id: 'COMPETITIVE_8P',
    playerCountLabel: '7–8 Players',
    playerCountNumeric: 8,
    modeName: 'Competitive Wholesale & Retail',
    humanRolesSummary: '1 TSO, 1 DSO, 2 BRPs, 1 CSP, 2 Suppliers, 1 End User',
    cpuRolesSummary: 'Remaining End User zones',
    coreDynamic: 'Head-to-head competition: 2 Suppliers fight for customers, and 2 BRPs compete in the EPEX auction.',
    humanSeatIds: ['TSO_1', 'DSO_1', 'BRP_1', 'BRP_2', 'CSP_1', 'SUPPLIER_1', 'SUPPLIER_2', 'END_USER_1'],
  },
  {
    id: 'FLOOR_10P',
    playerCountLabel: '9–10 Players',
    playerCountNumeric: 10,
    modeName: 'Full Dutch Market Floor',
    humanRolesSummary: '1 TSO, 2 DSOs, 2 BRPs, 2 CSPs, 1 Supplier, 2 End Users',
    cpuRolesSummary: 'Supplemental liquidity bots',
    coreDynamic: 'Two regional DSOs compete for limited CSP battery flexibility across different Dutch provinces.',
    humanSeatIds: ['TSO_1', 'DSO_1', 'DSO_2', 'BRP_1', 'BRP_2', 'CSP_1', 'CSP_2', 'SUPPLIER_1', 'END_USER_1', 'END_USER_2'],
  },
];

export const TIME_BLOCKS: TimeBlockInfo[] = [
  {
    index: 0,
    label: '00:00 – 03:00',
    shortLabel: '00–03',
    easyGroupIndex: 0,
    easyGroupLabel: 'Night (00–06)',
    periodName: 'Night Wind I',
    isNight: true,
    isSolarPeak: false,
    isEveningPeak: false,
    evAway: false,
    baseHouseLoadKw: 0.6,
    ambientTempDropC: 1.2,
  },
  {
    index: 1,
    label: '03:00 – 06:00',
    shortLabel: '03–06',
    easyGroupIndex: 0,
    easyGroupLabel: 'Night (00–06)',
    periodName: 'Night Trough',
    isNight: true,
    isSolarPeak: false,
    isEveningPeak: false,
    evAway: false,
    baseHouseLoadKw: 0.5,
    ambientTempDropC: 1.5,
  },
  {
    index: 2,
    label: '06:00 – 09:00',
    shortLabel: '06–09',
    easyGroupIndex: 1,
    easyGroupLabel: 'Morning (06–12)',
    periodName: 'Morning Commute',
    isNight: false,
    isSolarPeak: false,
    isEveningPeak: false,
    evAway: false,
    baseHouseLoadKw: 1.8,
    ambientTempDropC: 1.2,
  },
  {
    index: 3,
    label: '09:00 – 12:00',
    shortLabel: '09–12',
    easyGroupIndex: 1,
    easyGroupLabel: 'Morning (06–12)',
    periodName: 'Solar Ramp',
    isNight: false,
    isSolarPeak: true,
    isEveningPeak: false,
    evAway: true,
    baseHouseLoadKw: 0.9,
    ambientTempDropC: 0.6,
  },
  {
    index: 4,
    label: '12:00 – 15:00',
    shortLabel: '12–15',
    easyGroupIndex: 2,
    easyGroupLabel: 'Afternoon (12–18)',
    periodName: 'Solar Peak',
    isNight: false,
    isSolarPeak: true,
    isEveningPeak: false,
    evAway: true,
    baseHouseLoadKw: 1.0,
    ambientTempDropC: 0.4,
  },
  {
    index: 5,
    label: '15:00 – 18:00',
    shortLabel: '15–18',
    easyGroupIndex: 2,
    easyGroupLabel: 'Afternoon (12–18)',
    periodName: 'Afternoon Shoulder',
    isNight: false,
    isSolarPeak: false,
    isEveningPeak: false,
    evAway: false,
    baseHouseLoadKw: 1.6,
    ambientTempDropC: 0.9,
  },
  {
    index: 6,
    label: '18:00 – 21:00',
    shortLabel: '18–21',
    easyGroupIndex: 3,
    easyGroupLabel: 'Evening (18–24)',
    periodName: 'Evening Cooking Peak',
    isNight: false,
    isSolarPeak: false,
    isEveningPeak: true,
    evAway: false,
    baseHouseLoadKw: 2.7,
    ambientTempDropC: 1.4,
  },
  {
    index: 7,
    label: '21:00 – 24:00',
    shortLabel: '21–24',
    easyGroupIndex: 3,
    easyGroupLabel: 'Evening (18–24)',
    periodName: 'Late Evening',
    isNight: true,
    isSolarPeak: false,
    isEveningPeak: false,
    evAway: false,
    baseHouseLoadKw: 1.2,
    ambientTempDropC: 1.3,
  },
];

export interface RoleDefinition {
  id: PlayerRole;
  title: string;
  dutchTitle: string;
  entityExample: string;
  roleType: 'Commercial' | 'Regulated Monopoly' | 'Prosumer / Asset Owner';
  difficulty: number;
  gameplayStyle: string;
  primaryUiParadigm: string;
  winCondition: string;
  startingCashEur: number;
  actionGuide: {
    identity: string;
    decisions: {
      title: string;
      action: string;
      expectedOutcome: string;
    }[];
    concreteWalkthrough?: {
      badAction: string;
      goodAction: string;
    };
  };
}

export const ROLE_DEFINITIONS: RoleDefinition[] = [
  {
    id: 'END_USER',
    title: 'End User (Prosumer)',
    dutchTitle: 'De Slimme Prosumer',
    entityExample: 'Gelderland Cluster Leader (2,500 Smart Homes)',
    roleType: 'Prosumer / Asset Owner',
    difficulty: 2,
    gameplayStyle: 'Resource Management & Home Automation',
    primaryUiParadigm: 'Smart Home HEMS & 8-Block Gantt Scheduler',
    winCondition: '50 pts (Comfort: EV ≥ 80% by 06:00, Temp ≥ 19°C, Laundry run, 0 Fuse Trips) + 50 pts (Cost Savings vs. Passive Baseline).',
    startingCashEur: 250,
    actionGuide: {
      identity:
        'You manage a Dutch household with Solar PV (8 kW), Home Battery (15 kWh), EV (11 kW V2G), Heat Pump (4 kW), and Washing Machine (3 kW). In Multiplayer, your seat scales by M_scale = 2,500 homes (11 kW EV = 27.5 MW on the DSO grid!).',
      decisions: [
        {
          title: 'Decision 1: Choosing Your Contract (Phase 1)',
          action: 'Pick Fixed (with Terugleverkosten solar penalty) or Dynamic (hourly EPEX price + tax).',
          expectedOutcome:
            'On Fixed, absorb your own midday solar so net export is 0 kWh. On Dynamic, charge during negative midday/night prices and discharge in the 18–21 evening peak.',
        },
        {
          title: 'Decision 2: Watching Your Main Fuse Bar (17.25 kW Limit)',
          action: 'Stagger EV (11 kW), Battery Charge (5 kW), Heat Pump (4 kW), and Laundry (3 kW) or enable the 3×25A Load Balancer.',
          expectedOutcome:
            'Keeps net load ≤ 17.25 kW so your main fuse never trips in Phase 4 (avoiding a -25 pt comfort penalty).',
        },
      ],
      concreteWalkthrough: {
        badAction:
          'Bad Action (Passive User on Sunny Day): Leave solar exporting at -€0.05/kWh at noon (you pay to export!) and plug in EV + Heat Pump at 18:00 (+€0.45/kWh). Result: -€18.50 bill!',
        goodAction:
          'Good Action (Smart User): Charge Battery, run Laundry, and pre-heat house at 12:00–15:00 (curtail remaining solar if negative). At 18:00–21:00 turn Heat Pump OFF and discharge Battery/EV at €0.45/kWh. Result: +€9.40 net profit!',
      },
    },
  },
  {
    id: 'SUPPLIER',
    title: 'Supplier (Retailer)',
    dutchTitle: 'De Energieleverancier',
    entityExample: 'FlexStroom / VastZeker Retail Desk',
    roleType: 'Commercial',
    difficulty: 3,
    gameplayStyle: 'Pricing Strategy & Wholesale Risk Hedging',
    primaryUiParadigm: 'Tariff Sliders, Customer Elasticity & Hedge Matrix',
    winCondition: '50 pts (Net Profit Margin per Customer) + 50 pts (Market Share % of Retained Customers).',
    startingCashEur: 450000,
    actionGuide: {
      identity:
        'You buy electricity in bulk on the wholesale market (EPEX / OTC) and sell it via retail contracts to End Users.',
      decisions: [
        {
          title: 'Decision 1: Setting Retail Prices & Terugleverkosten (Phase 1)',
          action: 'Use sliders to set your Fixed Tariff (€/kWh), Solar Export Penalty, and Dynamic Markup.',
          expectedOutcome:
            'Lower tariffs win market share from competing Suppliers, but setting Fixed too low (<€0.22/kWh) causes losses if winter wholesale prices spike to €0.35/kWh.',
        },
        {
          title: 'Decision 2: Buying Electricity on EPEX Day-Ahead (Phase 2)',
          action: 'Match your EPEX demand purchases to your Expected Customer Load Forecast across all blocks.',
          expectedOutcome:
            'Accurate hedging locks in your costs; any unhedged shortage is billed at the volatile TenneT Imbalance Price in Phase 4!',
        },
      ],
    },
  },
  {
    id: 'CSP',
    title: 'CSP (Aggregator)',
    dutchTitle: 'Congestion Service Provider',
    entityExample: 'Virtual Power Plant (VPP) Fleet Desk',
    roleType: 'Commercial',
    difficulty: 4,
    gameplayStyle: 'Spatial Arbitrage & VPP Fleet Control',
    primaryUiParadigm: '4-Node Battery Wall & Dual-Zone GOPACS Order Ticket',
    winCondition: '100 pts scaled against target daily return on battery capacity (€/MW managed via GOPACS & TSO reserves).',
    startingCashEur: 320000,
    actionGuide: {
      identity:
        'You remotely control a Virtual Power Plant (VPP) fleet of batteries and smart EVs across the 4 Dutch regions.',
      decisions: [
        {
          title: 'Decision 1: Solving a DSO Congestion Alert on GOPACS (Phase 3)',
          action: 'Command VPP batteries in Congested Node East to Charge (+40 MW) AND batteries in Uncongested Node West to Discharge (-40 MW).',
          expectedOutcome:
            'National balance remains 0.0 MW, Node East drops from Red to Green, and the DSO pays you 40 MW × 3h × €60 = +€7,200 instant spread profit!',
        },
      ],
    },
  },
  {
    id: 'BRP',
    title: 'BRP (Wholesale Trader)',
    dutchTitle: 'Programmaverantwoordelijke',
    entityExample: 'NorthSea Wind & CCGT Trading Desk',
    roleType: 'Commercial',
    difficulty: 5,
    gameplayStyle: 'High-Frequency Trading & Passive Balancing',
    primaryUiParadigm: 'EPEX Merit Curve, Intraday Book & Live Imbalance Cockpit',
    winCondition: '70 pts (Net Trading Profit) + 30 pts (E-Program Forecast Accuracy / Imbalance Ratio).',
    startingCashEur: 1250000,
    actionGuide: {
      identity:
        'You manage giant Offshore Wind Parks (SRMC €0/MWh), Solar Fields, and Gas CCGT Plants (SRMC €90/MWh).',
      decisions: [
        {
          title: 'Decision 1: Bidding into the EPEX Day-Ahead Auction (Phase 2)',
          action: 'Submit supply & demand bids based on your portfolio Short-Run Marginal Cost (SRMC).',
          expectedOutcome:
            'If clearing settles at €110/MWh, both Wind and Gas run profitably. If clearing settles at €50/MWh, only Wind runs while Gas stays safely off.',
        },
        {
          title: 'Decision 2: Intraday Fixing (Phase 3) & Passive Balancing (Phase 4)',
          action: 'Trade in the Intraday Order Book when weather shifts, or slide your Live Override in Phase 4.',
          expectedOutcome:
            'Fixing a -30 MW wind shortage in Intraday avoids €800/MWh TenneT shortage fines. In Level 3 Expert Mode, over-steering triggers Regeltoestand 2 dual-pricing penalties!',
        },
      ],
    },
  },
  {
    id: 'DSO',
    title: 'DSO (Regional Grid)',
    dutchTitle: 'Regionale Netbeheerder',
    entityExample: 'Liander / Enexis / Stedin Grid Control',
    roleType: 'Regulated Monopoly',
    difficulty: 3,
    gameplayStyle: 'Infrastructure Defense & Congestion Bidding',
    primaryUiParadigm: 'Regional GIS Heat Map & GOPACS Subsidy Dispatcher',
    winCondition: '60 pts (0 Transformer Blackouts) + 40 pts (Remaining Regulated Budget Efficiency).',
    startingCashEur: 850000,
    actionGuide: {
      identity:
        'Guardian of regional medium/low-voltage cables and neighborhood transformers. You have a regulated public budget to prevent blackouts.',
      decisions: [
        {
          title: 'Decision 1: Spotting Red Cables & Posting GOPACS Bounties (Phase 2 → 3)',
          action: 'Click an overloaded regional cable (>100% load) and post a GOPACS spread bounty (e.g., €50–€75/MWh) or issue CBC caps.',
          expectedOutcome:
            'Attracts human or CPU CSPs to shift battery load and drop cable loading below 100%. If left >110% in Phase 4, the transformer trips offline (-40 KPI pts)!',
        },
      ],
    },
  },
  {
    id: 'TSO',
    title: 'TSO (National Grid)',
    dutchTitle: 'Landelijke Netbeheerder – TenneT',
    entityExample: 'TenneT National Control Center (380 kV)',
    roleType: 'Regulated Monopoly',
    difficulty: 4,
    gameplayStyle: 'Real-Time 50.00 Hz Crisis Management',
    primaryUiParadigm: '50 Hz Oscilloscope & aFRR/mFRRda Reserve Ladder',
    winCondition: '60 pts (Frequency kept within 49.90–50.10 Hz) + 40 pts (Balancing Cost Efficiency).',
    startingCashEur: 2000000,
    actionGuide: {
      identity:
        'Operator of the Dutch 380 kV high-voltage backbone and master of the 50.00 Hz national frequency.',
      decisions: [
        {
          title: 'Decision 1: Buying Balancing Reserves (Phase 1) & Activating Them (Phase 4)',
          action: 'Procure standby FCR/aFRR reserves in Phase 1 and dispatch upward/downward mFRRda blocks in Phase 4 when frequency drifts.',
          expectedOutcome:
            'Injects emergency MW to push frequency back to 50.00 Hz (f_t = 50.00 + ΔP_sys / 1000) and sets the official TenneT Imbalance Price.',
        },
      ],
    },
  },
];

export const WEATHER_SCENARIOS: WeatherScenario[] = [
  {
    dayNumber: 1,
    title: 'Day 1: Normal Spring Day',
    dutchSubtitle: 'Lenteweer met Middagzon & Avondpiek',
    description: 'Moderate North Sea breeze and strong midday solar generation in Gelderland & Brabant. Watch out for the 18:00–21:00 evening cooking and EV charging peak.',
    forecastWindPct: 65,
    forecastWindUncertainty: 10,
    forecastSunPct: 80,
    forecastSunUncertainty: 10,
    intradayEventTitle: 'Cloud Bank Over Veluwe & Synchronized EV Peak',
    intradayEventDescription: 'Solar output in East/South drops 15% in Block 12–15, while 30% of CPU Dynamic households schedule EV charging simultaneously in Block 12–15 and 18–21!',
    unplannedOutageTitle: 'NorNed Interconnector Derating (-150 MW)',
    unplannedOutageMw: -150,
    solarProfile: [0, 0, 0.25, 0.78, 0.92, 0.40, 0.04, 0],
    windProfile: [0.70, 0.75, 0.62, 0.55, 0.50, 0.58, 0.64, 0.72],
    actualSolarProfile: [0, 0, 0.24, 0.72, 0.80, 0.36, 0.02, 0],
    actualWindProfile: [0.68, 0.78, 0.60, 0.52, 0.48, 0.55, 0.60, 0.74],
    ambientOutdoorTempC: 11,
  },
  {
    dayNumber: 2,
    title: 'Day 2: Sunny Sunday Negative Price Trap',
    dutchSubtitle: 'Zonnige Zondag – Negatieve EPEX & Terugleverkosten',
    description: 'Low weekend industrial demand combined with 98% solar irradiation drives midday EPEX prices down to -120 €/MWh! East/South DSO transformers face extreme solar export overload.',
    forecastWindPct: 55,
    forecastWindUncertainty: 12,
    forecastSunPct: 96,
    forecastSunUncertainty: 5,
    intradayEventTitle: 'Record Solar Surge in Gelderland (+142% Transformer Load)',
    intradayEventDescription: 'Unclouded skies push rooftop PV to 100% capacity. Fixed-contract households dumping solar pay -0.11 €/kWh penalty; Dynamic users pay if exporting at negative EPEX prices!',
    unplannedOutageTitle: 'CobraCable Export Trip (+220 MW Trapped Surplus)',
    unplannedOutageMw: 220,
    solarProfile: [0, 0, 0.38, 0.95, 1.05, 0.55, 0.08, 0],
    windProfile: [0.60, 0.65, 0.55, 0.50, 0.48, 0.52, 0.45, 0.50],
    actualSolarProfile: [0, 0, 0.40, 0.98, 1.10, 0.58, 0.09, 0],
    actualWindProfile: [0.62, 0.66, 0.54, 0.52, 0.50, 0.50, 0.42, 0.48],
    ambientOutdoorTempC: 16,
  },
  {
    dayNumber: 3,
    title: 'Day 3: Dunkelflaute Winter Crisis',
    dutchSubtitle: 'Dunkelflaute – Windstil, Bewolkt & Vorst (-3°C)',
    description: 'Zero solar and near-zero wind across the Netherlands during a freezing winter snap. Gas CCGT and peaker plants set sky-high EPEX prices up to +420 €/MWh.',
    forecastWindPct: 18,
    forecastWindUncertainty: 8,
    forecastSunPct: 15,
    forecastSunUncertainty: 5,
    intradayEventTitle: 'Eemshaven Gas Unit Outage & Heat Pump Surge',
    intradayEventDescription: 'A 180 MW CCGT unit trips on Intraday, while freezing temperatures force every household heat pump to run continuously. Severe scarcity in Evening Peak!',
    unplannedOutageTitle: 'Rijnmond 400 MW CCGT Unit Unplanned Trip at 17:00',
    unplannedOutageMw: -400,
    solarProfile: [0, 0, 0.04, 0.14, 0.16, 0.05, 0, 0],
    windProfile: [0.22, 0.20, 0.18, 0.15, 0.14, 0.12, 0.10, 0.15],
    actualSolarProfile: [0, 0, 0.03, 0.12, 0.13, 0.03, 0, 0],
    actualWindProfile: [0.20, 0.18, 0.15, 0.12, 0.10, 0.09, 0.08, 0.13],
    ambientOutdoorTempC: -3,
  },
  {
    dayNumber: 4,
    title: 'Day 4: Storm Darragh Wind Cut-Off',
    dutchSubtitle: 'Noordwesterstorm – Windturbine Cut-Off & Regeltoestand 2',
    description: 'Gale-force winds initially flood the grid with cheap offshore power (-45 €/MWh at night), but wind speeds exceed 25 m/s in the afternoon, triggering automatic turbine safety cut-offs!',
    forecastWindPct: 95,
    forecastWindUncertainty: 25,
    forecastSunPct: 30,
    forecastSunUncertainty: 15,
    intradayEventTitle: 'Hollandse Kust Wind Cut-Off (-350 MW Sudden Drop)',
    intradayEventDescription: 'Storm gusts exceed 27 m/s during Blocks 15–18 and 18–21, tripping offshore wind strings offline and causing oscillating Regeltoestand 2 imbalance penalties!',
    unplannedOutageTitle: 'Hollandse Kust Noord 350 MW Cut-Off Trip',
    unplannedOutageMw: -350,
    solarProfile: [0, 0, 0.10, 0.28, 0.32, 0.12, 0, 0],
    windProfile: [1.05, 1.12, 1.00, 0.92, 0.85, 0.70, 0.65, 0.80],
    actualSolarProfile: [0, 0, 0.08, 0.25, 0.28, 0.10, 0, 0],
    actualWindProfile: [1.08, 1.15, 0.98, 0.88, 0.60, 0.22, 0.18, 0.55],
    ambientOutdoorTempC: 5,
  },
];

export const RETAIL_CONTRACT_OFFERS: RetailContractOffer[] = [
  {
    id: 'FIXED',
    supplierName: 'VastZeker BV',
    badgeTitle: 'FIXED CONTRACT',
    importRateEurPerKwh: 0.32,
    isDynamic: false,
    dynamicMarkupEurPerKwh: 0,
    exportBaseEurPerKwh: 0.05,
    solarPenaltyEurPerKwh: 0.11, // -0.11 €/kWh terugleverkosten! Net export = -0.06 €/kWh!
    energyTaxEurPerKwh: 0.13,
    cspDailyBonusEur: 0,
    cspControlsHalfBattery: false,
    description: 'Protected from evening EPEX price spikes, but heavily penalized by -0.11 €/kWh solar feed-in fees (Terugleverkosten) if you export unconsumed midday solar.',
  },
  {
    id: 'DYNAMIC',
    supplierName: 'FlexStroom NL',
    badgeTitle: 'DYNAMIC EPEX CONTRACT',
    importRateEurPerKwh: 0,
    isDynamic: true,
    dynamicMarkupEurPerKwh: 0.02,
    exportBaseEurPerKwh: 0,
    solarPenaltyEurPerKwh: 0,
    energyTaxEurPerKwh: 0.13,
    cspDailyBonusEur: 0,
    cspControlsHalfBattery: false,
    description: 'Hourly EPEX Spot price passed directly to your meter. Get paid to charge your EV during negative solar/wind hours, but pay full wholesale price during evening peaks!',
  },
  {
    id: 'HYBRID_CSP',
    supplierName: 'GridHero + CSP',
    badgeTitle: 'DYNAMIC + AUTO-CSP',
    importRateEurPerKwh: 0,
    isDynamic: true,
    dynamicMarkupEurPerKwh: 0.02,
    exportBaseEurPerKwh: 0,
    solarPenaltyEurPerKwh: 0,
    energyTaxEurPerKwh: 0.13,
    cspDailyBonusEur: 15.0,
    cspControlsHalfBattery: true,
    description: 'Dynamic EPEX tariff plus a guaranteed +€15.00/day flexibility payout. In exchange, the CSP aggregator automatically controls 50% of your home battery during grid alerts.',
  },
];

export function createInitialHemsSchedule(): HemsBlockSchedule[] {
  return TIME_BLOCKS.map((b) => ({
    blockIndex: b.index,
    solarCurtail: false,
    batteryMode: b.isSolarPeak ? 'AUTO_SELF' : b.isEveningPeak ? 'DISCHARGE' : 'IDLE',
    evMode: b.evAway
      ? 'AWAY'
      : b.index === 1
      ? 'CHARGE_11KW'
      : 'IDLE',
    heatPumpOn: b.index === 1 || b.index === 4 || b.index === 6,
    laundryOn: b.index === 4,
  }));
}

/**
 * Step 2: Day-Ahead EPEX Merit Order Clearing Engine
 * Q_S(P_DA,t) = Q_D(P_DA,t)
 */
export function calculateEpexClearingPrices(
  scenario: WeatherScenario,
  playerBids: EpexBid[] = [],
  useActuals = false,
  difficulty: DifficultyLevel = 2
): number[] {
  // On Level 1 (Starter/Trainee), weather forecast error is 0% (what you plan is what happens!)
  const effectiveActuals = useActuals && difficulty > 1;
  const solar = effectiveActuals ? scenario.actualSolarProfile : scenario.solarProfile;
  const wind = effectiveActuals ? scenario.actualWindProfile : scenario.windProfile;

  const baseDemandProfile = [9200, 8800, 12800, 13200, 12900, 14100, 15800, 11400];

  return TIME_BLOCKS.map((_, i) => {
    const demandColdBoost = scenario.ambientOutdoorTempC < 2 ? 1800 : 0;
    const totalDemandMw = baseDemandProfile[i] + demandColdBoost;

    const windSupplyMw = wind[i] * 6800;
    const solarSupplyMw = solar[i] * 8200;
    const nuclearSupplyMw = 500; // Borssele

    const playerSupplyDelta = playerBids
      .filter((b) => b.blockIndex === i && b.type === 'SUPPLY' && b.priceEurMwh <= 120)
      .reduce((acc, b) => acc + b.volumeMw, 0);
    const playerDemandDelta = playerBids
      .filter((b) => b.blockIndex === i && b.type === 'DEMAND' && b.priceEurMwh >= 60)
      .reduce((acc, b) => acc + b.volumeMw, 0);

    const residualLoadMw =
      totalDemandMw + playerDemandDelta - (windSupplyMw + solarSupplyMw + nuclearSupplyMw + playerSupplyDelta);

    let price: number;
    if (residualLoadMw < -2500) {
      price = Math.max(-140, Math.round(-15 + (residualLoadMw + 2500) * 0.035));
    } else if (residualLoadMw < 0) {
      price = Math.round((residualLoadMw / 2500) * 18);
    } else if (residualLoadMw < 3500) {
      price = Math.round(35 + (residualLoadMw / 3500) * 55);
    } else if (residualLoadMw < 6800) {
      price = Math.round(90 + ((residualLoadMw - 3500) / 3300) * 85);
    } else {
      price = Math.min(650, Math.round(175 + ((residualLoadMw - 6800) / 2500) * 260));
    }

    return price;
  });
}

/**
 * Step 1: Aggregating End-User Load, Main Fuse Trip Check (17.25 kW),
 * and Micro-to-Macro Scaling (M_scale = 2,500 homes -> MW node impact).
 */
export function simulateHemsDay(
  schedule: HemsBlockSchedule[],
  scenario: WeatherScenario,
  epexPricesEurMwh: number[],
  contractType: RetailContractType,
  batteryCapacityKwh: number = 15,
  fuseLimitKw: number = 17.25,
  smartLoadBalancerEnabled: boolean = false,
  dsoBlackoutBlocks: boolean[] = [false, false, false, false, false, false, false, false],
  difficulty: DifficultyLevel = 2
): HemsSimulatedBlockResult[] {
  const contract =
    RETAIL_CONTRACT_OFFERS.find((c) => c.id === contractType) || RETAIL_CONTRACT_OFFERS[1];

  let currentBatteryKwh = batteryCapacityKwh * 0.4;
  let currentEvKwh = 60 * 0.5;
  let currentTempC = 20.5;

  const maxBatteryKw = batteryCapacityKwh > 15 ? 7.5 : 5.0;
  const blockHours = 3;

  // Identify lowest price blocks for Level 1/2 Coach Hints
  const minEpex = Math.min(...epexPricesEurMwh);
  const maxEpex = Math.max(...epexPricesEurMwh);

  return TIME_BLOCKS.map((block, i) => {
    const item = schedule[i] || {
      blockIndex: i,
      solarCurtail: false,
      batteryMode: 'IDLE',
      evMode: block.evAway ? 'AWAY' : 'IDLE',
      heatPumpOn: false,
      laundryOn: false,
    };

    const isBlackout = dsoBlackoutBlocks[i];

    if (i === 6) {
      currentEvKwh = Math.min(currentEvKwh, 60 * 0.32);
    }

    const rawSolarKw = Number((8.0 * scenario.solarProfile[i]).toFixed(2));
    const solarGenKw = item.solarCurtail || isBlackout ? 0 : rawSolarKw;

    const heatPumpKw = item.heatPumpOn && !isBlackout ? 4.0 : 0;
    const laundryKw = item.laundryOn && !isBlackout ? 3.0 : 0;

    let evKw = 0;
    if (!block.evAway && !isBlackout) {
      if (item.evMode === 'CHARGE_11KW') {
        const roomKwh = Math.max(0, 60 - currentEvKwh);
        evKw = Math.min(11.0, Number((roomKwh / blockHours).toFixed(2)));
      } else if (item.evMode === 'V2G_DISCHARGE_11KW') {
        const availKwh = Math.max(0, currentEvKwh - 12);
        evKw = -Math.min(11.0, Number((availKwh / blockHours).toFixed(2)));
      }
    }

    const effectiveCapKwh = contract.cspControlsHalfBattery
      ? batteryCapacityKwh * 0.65
      : batteryCapacityKwh;
    let batteryKw = 0;
    if (!isBlackout) {
      if (item.batteryMode === 'CHARGE') {
        const roomKwh = Math.max(0, effectiveCapKwh - currentBatteryKwh);
        batteryKw = Math.min(maxBatteryKw, Number((roomKwh / blockHours).toFixed(2)));
      } else if (item.batteryMode === 'DISCHARGE') {
        const availKwh = Math.max(0, currentBatteryKwh);
        batteryKw = -Math.min(maxBatteryKw, Number((availKwh / blockHours).toFixed(2)));
      } else if (item.batteryMode === 'AUTO_SELF') {
        const nonBattNetKw = block.baseHouseLoadKw + heatPumpKw + laundryKw + evKw - solarGenKw;
        if (nonBattNetKw < 0) {
          const roomKwh = Math.max(0, effectiveCapKwh - currentBatteryKwh);
          batteryKw = Math.min(
            maxBatteryKw,
            Math.abs(nonBattNetKw),
            Number((roomKwh / blockHours).toFixed(2))
          );
        } else if (nonBattNetKw > 0) {
          const availKwh = Math.max(0, currentBatteryKwh);
          batteryKw = -Math.min(
            maxBatteryKw,
            nonBattNetKw,
            Number((availKwh / blockHours).toFixed(2))
          );
        }
      }
    }

    const requestedEvKw = evKw;
    const requestedBatteryKw = batteryKw;
    let isChargingThrottled = false;

    let netGridKw = Number(
      (block.baseHouseLoadKw + heatPumpKw + laundryKw + evKw + batteryKw - solarGenKw).toFixed(2)
    );

    // Physical 3×25A (17.25 kW) Household Connection Cap:
    // A household cannot draw or export more than fuseLimitKw (17.25 kW) in a single slot.
    // Excess load automatically throttles EV and Battery charging speed!
    if (Math.abs(netGridKw) > fuseLimitKw) {
      isChargingThrottled = true;
      const excessKw = Math.abs(netGridKw) - fuseLimitKw;
      if (netGridKw > 0) {
        // First reduce battery charging speed, then reduce EV charging speed
        const cutBatt = Math.min(Math.max(0, batteryKw), excessKw);
        batteryKw = Number((batteryKw - cutBatt).toFixed(2));
        const remExcess = excessKw - cutBatt;
        if (remExcess > 0 && evKw > 0) {
          evKw = Number(Math.max(0, evKw - remExcess).toFixed(2));
        }
      } else {
        // Export exceeds 17.25 kW: throttle V2G or battery discharge
        const cutEv = Math.min(Math.abs(Math.min(0, evKw)), excessKw);
        evKw = Number((evKw + cutEv).toFixed(2));
      }
      netGridKw = Number(
        Math.max(
          -fuseLimitKw,
          Math.min(
            fuseLimitKw,
            block.baseHouseLoadKw + heatPumpKw + laundryKw + evKw + batteryKw - solarGenKw
          )
        ).toFixed(2)
      );
    }

    const absLoadKw = Number(Math.abs(netGridKw).toFixed(2));
    let fuseStatus: 'SAFE' | 'WARNING' | 'OVERLOAD' = 'SAFE';
    if (isChargingThrottled || absLoadKw >= fuseLimitKw - 0.1) {
      fuseStatus = 'WARNING';
    } else if (absLoadKw > 12.0) {
      fuseStatus = 'WARNING';
    }

    const fuseTripped = isBlackout;

    if (!fuseTripped) {
      currentBatteryKwh = Math.max(
        0,
        Math.min(batteryCapacityKwh, currentBatteryKwh + batteryKw * blockHours)
      );
      if (!block.evAway) {
        currentEvKwh = Math.max(0, Math.min(60, currentEvKwh + evKw * blockHours));
      }
      const winterMultiplier = scenario.ambientOutdoorTempC < 2 ? 1.35 : 0.85;
      if (heatPumpKw > 0) {
        currentTempC = Math.min(23.0, Number((currentTempC + 1.1).toFixed(1)));
      } else {
        currentTempC = Number(
          (currentTempC - block.ambientTempDropC * winterMultiplier).toFixed(1)
        );
      }
    } else {
      currentTempC = Number((currentTempC - 1.5).toFixed(1));
    }

    const epexEurKwh = epexPricesEurMwh[i] / 1000;
    const netEnergyKwh = netGridKw * blockHours;
    let blockCostEur = 0;

    if (!fuseTripped) {
      if (netEnergyKwh >= 0) {
        const unitImportPrice = contract.isDynamic
          ? epexEurKwh + contract.dynamicMarkupEurPerKwh + contract.energyTaxEurPerKwh
          : contract.importRateEurPerKwh + contract.energyTaxEurPerKwh;
        blockCostEur = Number((netEnergyKwh * unitImportPrice).toFixed(2));
      } else {
        const exportedKwh = Math.abs(netEnergyKwh);
        if (contract.isDynamic) {
          blockCostEur = Number((-exportedKwh * epexEurKwh).toFixed(2));
        } else {
          // On Level 1 (Starter), Terugleverkosten solar penalty is disabled for easy learning
          const penalty = difficulty === 1 ? 0 : contract.solarPenaltyEurPerKwh;
          const netFixedFeedIn = contract.exportBaseEurPerKwh - penalty;
          blockCostEur = Number((-exportedKwh * netFixedFeedIn).toFixed(2));
        }
      }
    }

    // Smart Assistant Coach Hints for Level 1 & Level 2
    let coachRecommended = false;
    let coachHintText: string | undefined;
    if (DIFFICULTY_CONFIGS[difficulty].coachHintsEnabled) {
      if (epexPricesEurMwh[i] <= minEpex + 12) {
        coachRecommended = true;
        coachHintText =
          epexPricesEurMwh[i] < 0
            ? 'Negative EPEX price! Charge Battery/EV, run Laundry & curtail excess solar!'
            : 'Cheapest hour of the day! Ideal slot for EV charging, Heat Pump & Laundry.';
      } else if (epexPricesEurMwh[i] >= maxEpex - 15 && block.isEveningPeak) {
        coachRecommended = true;
        coachHintText =
          'Expensive Evening Peak! Turn Heat Pump OFF and Discharge Battery/EV to grid!';
      }
    }

    return {
      blockIndex: i,
      solarGenKw,
      batteryKw,
      evKw,
      requestedEvKw,
      requestedBatteryKw,
      isChargingThrottled,
      heatPumpKw,
      laundryKw,
      baseLoadKw: block.baseHouseLoadKw,
      netGridKw,
      macroClusterMw: householdKwToClusterMw(netGridKw),
      absLoadKw,
      fuseStatus,
      fuseTripped,
      batterySocPct: Math.round((currentBatteryKwh / batteryCapacityKwh) * 100),
      evSocPct: Math.round((currentEvKwh / 60) * 100),
      indoorTempC: currentTempC,
      epexPriceEurMwh: epexPricesEurMwh[i],
      blockCostEur,
      coachRecommended,
      coachHintText,
    };
  });
}

/**
 * Step 3: Nodal Load-Flow & DSO Congestion Engine
 * F_{n,t} = Sum(Gen) - Sum(Users * M_scale) - Sum(CSP_Fleet)
 */
export function createRegionalNodes(
  scenario: WeatherScenario,
  epexPrices: number[],
  existingUpgrades: Record<GridNodeId, number> = {
    NODE_NORTH: 0,
    NODE_EAST: 0,
    NODE_WEST: 0,
    NODE_PORT: 0,
  }
): RegionalNodeState[] {
  let cheapestBlock = 0;
  epexPrices.forEach((p, idx) => {
    if (p < epexPrices[cheapestBlock]) cheapestBlock = idx;
  });

  const nodes: RegionalNodeState[] = [
    {
      id: 'NODE_NORTH',
      name: 'Node 1: North / Coast',
      dutchRegion: 'Eemshaven & Noordzee (Liander/Enexis)',
      character: 'Heavy Offshore Wind generation, low regional load',
      thermalLimitMw: 550 + existingUpgrades.NODE_NORTH * 75,
      scheduledFlowMw: [],
      actualFlowMw: [],
      gopacsSolvedMw: [0, 0, 0, 0, 0, 0, 0, 0],
      cbcCappedMw: 0,
      transformerTrippedBlocks: [false, false, false, false, false, false, false, false],
      waitingListConnections: 14,
      upgradeLevel: existingUpgrades.NODE_NORTH,
    },
    {
      id: 'NODE_EAST',
      name: 'Node 2: East / South',
      dutchRegion: 'Gelderland & Brabant (Liander/Enexis)',
      character: 'Heavy Rooftop Solar PV & 2,500-Home EV Clusters, tight DSO transformers!',
      thermalLimitMw: 420 + existingUpgrades.NODE_EAST * 75,
      scheduledFlowMw: [],
      actualFlowMw: [],
      gopacsSolvedMw: [0, 0, 0, 0, 0, 0, 0, 0],
      cbcCappedMw: 0,
      transformerTrippedBlocks: [false, false, false, false, false, false, false, false],
      waitingListConnections: 68,
      upgradeLevel: existingUpgrades.NODE_EAST,
    },
    {
      id: 'NODE_WEST',
      name: 'Node 3: West (Randstad)',
      dutchRegion: 'Noord- & Zuid-Holland (Stedin/Liander)',
      character: 'Dense residential & commercial demand, moderate grid capacity',
      thermalLimitMw: 600 + existingUpgrades.NODE_WEST * 75,
      scheduledFlowMw: [],
      actualFlowMw: [],
      gopacsSolvedMw: [0, 0, 0, 0, 0, 0, 0, 0],
      cbcCappedMw: 0,
      transformerTrippedBlocks: [false, false, false, false, false, false, false, false],
      waitingListConnections: 42,
      upgradeLevel: existingUpgrades.NODE_WEST,
    },
    {
      id: 'NODE_PORT',
      name: 'Node 4: Port / Industrial',
      dutchRegion: 'Rotterdam Maasvlakte & Zeeland (Stedin)',
      character: 'Heavy industrial load, CCGT gas plants & hydrogen electrolyzers',
      thermalLimitMw: 650 + existingUpgrades.NODE_PORT * 75,
      scheduledFlowMw: [],
      actualFlowMw: [],
      gopacsSolvedMw: [0, 0, 0, 0, 0, 0, 0, 0],
      cbcCappedMw: 0,
      transformerTrippedBlocks: [false, false, false, false, false, false, false, false],
      waitingListConnections: 29,
      upgradeLevel: existingUpgrades.NODE_PORT,
    },
  ];

  nodes.forEach((node) => {
    node.scheduledFlowMw = TIME_BLOCKS.map((b, i) => {
      const sun = scenario.solarProfile[i];
      const wind = scenario.windProfile[i];
      const syncPeakMw = i === cheapestBlock ? -115 : 0;

      if (node.id === 'NODE_NORTH') {
        return Math.round(wind * 640 - 110 + (i === cheapestBlock ? -45 : 0));
      }
      if (node.id === 'NODE_EAST') {
        if (b.isSolarPeak && sun > 0.65) {
          return Math.round(sun * 560 - 95);
        }
        if (b.isEveningPeak) {
          const winterHeat = scenario.ambientOutdoorTempC < 2 ? -130 : -65;
          return Math.round(-410 + winterHeat);
        }
        return Math.round(sun * 380 - 190 + syncPeakMw);
      }
      if (node.id === 'NODE_WEST') {
        const eveningRush = b.isEveningPeak ? -210 : 0;
        return Math.round(sun * 190 + wind * 140 - 390 + eveningRush + syncPeakMw * 0.7);
      }
      const gasDispatch = epexPrices[i] > 110 ? 310 : 120;
      const electrolyzerLoad = epexPrices[i] < 15 ? -290 : -90;
      return Math.round(gasDispatch + wind * 180 - 340 + electrolyzerLoad);
    });
    node.actualFlowMw = [...node.scheduledFlowMw];
  });

  return nodes;
}

/**
 * Step 4: GOPACS Congestion Spread Matcher Validation
 * Checks National Balance Neutrality (ΔP_A + ΔP_B = 0 MW) and Safe Node Check (<100% thermal load).
 */
export function validateGopacsPairedOrder(
  req: GopacsRequest,
  counterNode: RegionalNodeState
): { valid: boolean; reason: string; counterLoadAfterPct: number } {
  const blockIdx = req.blockIndex;
  const curCounterFlow = counterNode.actualFlowMw[blockIdx] ?? 0;
  // If congested node reduces export (-V_match), counter node increases export (+V_match)
  const deltaB =
    req.direction === 'REDUCE_GENERATION_OR_INCREASE_LOAD'
      ? req.requiredMw
      : -req.requiredMw;
  const newCounterFlow = curCounterFlow + deltaB;
  const counterLoadAfterPct = Math.round(
    (Math.abs(newCounterFlow) / counterNode.thermalLimitMw) * 100
  );

  if (req.nodeId === counterNode.id) {
    return {
      valid: false,
      reason: 'Counter-node must be a different regional DSO zone than the congested zone.',
      counterLoadAfterPct,
    };
  }

  if (counterLoadAfterPct > 100) {
    return {
      valid: false,
      reason: `Safe Node Check Failed: Dispatching ${deltaB > 0 ? `+${deltaB}` : deltaB} MW in ${counterNode.name} would push its transformer to ${counterLoadAfterPct}% (>100% limit)! Pick another uncongested node.`,
      counterLoadAfterPct,
    };
  }

  return {
    valid: true,
    reason: `Valid IDCONS Balanced Pair: ΔP_A + ΔP_B = 0 MW (${counterNode.name} post-dispatch load: ${counterLoadAfterPct}% ≤ 100%).`,
    counterLoadAfterPct,
  };
}

export function generateGopacsRequests(nodes: RegionalNodeState[]): GopacsRequest[] {
  const requests: GopacsRequest[] = [];

  nodes.forEach((node) => {
    node.actualFlowMw.forEach((flowMw, blockIdx) => {
      const absFlow = Math.abs(flowMw);
      const loadPct = (absFlow / node.thermalLimitMw) * 100;
      if (loadPct > 98) {
        const overloadMw = Math.max(25, Math.ceil((absFlow - node.thermalLimitMw * 0.9) / 5) * 5);
        const direction =
          flowMw > 0
            ? 'REDUCE_GENERATION_OR_INCREASE_LOAD'
            : 'REDUCE_LOAD_OR_INCREASE_GENERATION';
        const dsoOperator =
          node.id === 'NODE_EAST' || node.id === 'NODE_NORTH'
            ? 'Liander'
            : node.id === 'NODE_WEST'
            ? 'Stedin'
            : 'Enexis';

        requests.push({
          id: `gopacs-${node.id}-${blockIdx}`,
          nodeId: node.id,
          nodeName: node.name,
          blockIndex: blockIdx,
          blockLabel: TIME_BLOCKS[blockIdx].shortLabel,
          direction,
          requiredMw: overloadMw,
          remainingMw: overloadMw,
          maxSpreadEurMwh: Math.min(145, Math.round(38 + (loadPct - 98) * 1.8)),
          dsoOperator,
          solvedByPlayer: false,
          solvedByCpu: false,
        });
      }
    });
  });

  if (requests.length === 0) {
    requests.push({
      id: 'gopacs-NODE_EAST-4',
      nodeId: 'NODE_EAST',
      nodeName: 'Node 2: East / South',
      blockIndex: 4,
      blockLabel: '12–15',
      direction: 'REDUCE_GENERATION_OR_INCREASE_LOAD',
      requiredMw: 40,
      remainingMw: 40,
      maxSpreadEurMwh: 65,
      dsoOperator: 'Liander',
      solvedByPlayer: false,
      solvedByCpu: false,
    });
    requests.push({
      id: 'gopacs-NODE_EAST-6',
      nodeId: 'NODE_EAST',
      nodeName: 'Node 2: East / South',
      blockIndex: 6,
      blockLabel: '18–21',
      direction: 'REDUCE_LOAD_OR_INCREASE_GENERATION',
      requiredMw: 45,
      remainingMw: 45,
      maxSpreadEurMwh: 78,
      dsoOperator: 'Liander',
      solvedByPlayer: false,
      solvedByCpu: false,
    });
  }

  return requests;
}

export function generateIntradayOrderBook(
  _scenario: WeatherScenario,
  epexPrices: number[]
): IntradayOrder[] {
  const orders: IntradayOrder[] = [];
  const cpuBrps = ['NorthSea Wind BRP', 'Rijnmond CCGT BV', 'ZonKracht Aggregator', 'Delta Trading'];
  const nodes: GridNodeId[] = ['NODE_NORTH', 'NODE_EAST', 'NODE_WEST', 'NODE_PORT'];

  TIME_BLOCKS.forEach((_, idx) => {
    const basePrice = epexPrices[idx];
    orders.push({
      id: `id-buy-${idx}`,
      owner: cpuBrps[idx % cpuBrps.length],
      isPlayer: false,
      side: 'BUY',
      blockIndex: idx,
      volumeMw: 25 + (idx % 3) * 15,
      priceEurMwh: Math.round(basePrice + 12 + (idx % 4) * 5),
      nodeId: nodes[idx % nodes.length],
      filled: false,
    });
    orders.push({
      id: `id-sell-${idx}`,
      owner: cpuBrps[(idx + 1) % cpuBrps.length],
      isPlayer: false,
      side: 'SELL',
      blockIndex: idx,
      volumeMw: 30 + (idx % 2) * 20,
      priceEurMwh: Math.round(basePrice - 8 + (idx % 3) * 4),
      nodeId: nodes[(idx + 2) % nodes.length],
      filled: false,
    });
  });

  return orders;
}

/**
 * Step 5: Real-Time Delivery, Frequency & TenneT Imbalance Engine (Phase 4)
 * Uses exact System Inertia Constant K_f = 1,000 MW/Hz:
 * f_t = 50.00 + (ΔP_sys,t / 1000)
 */
export function computeTenneTImbalanceTick(
  scenario: WeatherScenario,
  blockIndex: number,
  epexPrice: number,
  brpOverrideMw: number,
  tsoManualReserveMw: number,
  autoAfrrEnabled: boolean,
  tickSeed: number,
  difficulty: DifficultyLevel = 2
): {
  systemImbalanceMw: number;
  regulationState: RegulationState;
  imbalancePriceEurMwh: number;
  shortPenaltyPriceEurMwh: number;
  longPayoutPriceEurMwh: number;
  frequencyHz: number;
} {
  const diffCfg = DIFFICULTY_CONFIGS[difficulty];

  const windDelta =
    difficulty === 1
      ? 0
      : scenario.actualWindProfile[blockIndex] - scenario.windProfile[blockIndex];
  const solarDelta =
    difficulty === 1
      ? 0
      : scenario.actualSolarProfile[blockIndex] - scenario.solarProfile[blockIndex];

  const unplannedOutageMw =
    diffCfg.unplannedOutagesEnabled && (blockIndex === 5 || blockIndex === 6)
      ? (scenario.unplannedOutageMw ?? -150) * 0.35
      : 0;

  const oscillatoryNoise =
    difficulty === 1
      ? Math.sin(tickSeed * 0.7) * 18
      : Math.sin(tickSeed * 0.9) * 42 + Math.cos(tickSeed * 0.4) * 28;

  const rawWeatherImbalanceMw = Math.round(
    windDelta * 1400 + solarDelta * 1200 + unplannedOutageMw + oscillatoryNoise
  );

  const systemImbalanceMw = Math.round(
    rawWeatherImbalanceMw + brpOverrideMw + tsoManualReserveMw
  );

  // Determine Regeltoestand (-1, +1, or 2 in Level 3 Expert Mode)
  let regulationState: RegulationState = systemImbalanceMw < 0 ? 1 : -1;
  if (
    diffCfg.allowRegeltoestand2 &&
    ((rawWeatherImbalanceMw < -30 && brpOverrideMw + tsoManualReserveMw > 35) ||
      (rawWeatherImbalanceMw > 30 && brpOverrideMw + tsoManualReserveMw < -35) ||
      (scenario.dayNumber === 4 && Math.abs(systemImbalanceMw) < 65))
  ) {
    regulationState = 2;
  }

  const scarcityMultiplier = autoAfrrEnabled ? 1.0 : 1.75;
  const upwardPrice = Math.round(
    Math.max(epexPrice + 45, epexPrice + Math.abs(systemImbalanceMw) * 1.45 * scarcityMultiplier)
  );
  const downwardPrice = Math.round(
    Math.min(epexPrice - 35, epexPrice - Math.abs(systemImbalanceMw) * 1.15)
  );

  let imbalancePriceEurMwh = upwardPrice;
  let shortPenaltyPriceEurMwh = upwardPrice;
  let longPayoutPriceEurMwh = upwardPrice;

  if (regulationState === 1) {
    imbalancePriceEurMwh = upwardPrice;
    shortPenaltyPriceEurMwh = upwardPrice;
    longPayoutPriceEurMwh = upwardPrice;
  } else if (regulationState === -1) {
    imbalancePriceEurMwh = downwardPrice;
    shortPenaltyPriceEurMwh = downwardPrice;
    longPayoutPriceEurMwh = downwardPrice;
  } else {
    imbalancePriceEurMwh = upwardPrice;
    shortPenaltyPriceEurMwh = upwardPrice;
    longPayoutPriceEurMwh = downwardPrice;
  }

  // Exact inertia formula: f_t = 50.00 + (ΔP_sys,t / K_f) where K_f = 1,000 MW/Hz
  const K_f = 1000;
  const effectiveDeltaP = autoAfrrEnabled ? systemImbalanceMw * 0.72 : systemImbalanceMw;
  const frequencyHz = Number(
    Math.max(49.45, Math.min(50.55, 50.0 + effectiveDeltaP / K_f)).toFixed(3)
  );

  return {
    systemImbalanceMw,
    regulationState,
    imbalancePriceEurMwh,
    shortPenaltyPriceEurMwh,
    longPayoutPriceEurMwh,
    frequencyHz,
  };
}

export function createInitialSupplierState(): SupplierState {
  return {
    fixedRateEurKwh: 0.31,
    dynamicMarkupEurKwh: 0.02,
    terugleverKostenEurKwh: 0.09,
    activeHouseholds: 34500,
    marketSharePct: 34.5,
    otcHedgedMwPerBlock: 85,
    epexPurchasedMw: [75, 70, 105, 95, 90, 115, 145, 95],
  };
}

export function createInitialCspFleet(): CspFleetNodePool[] {
  return [
    {
      nodeId: 'NODE_NORTH',
      nodeName: 'Node 1: North / Coast',
      availableChargeMw: 80,
      availableDischargeMw: 65,
      socPct: 48,
      dispatchedMwByBlock: [0, 0, 0, 0, 0, 0, 0, 0],
    },
    {
      nodeId: 'NODE_EAST',
      nodeName: 'Node 2: East / South (Gelderland)',
      availableChargeMw: 95,
      availableDischargeMw: 85,
      socPct: 52,
      dispatchedMwByBlock: [0, 0, 0, 0, 0, 0, 0, 0],
    },
    {
      nodeId: 'NODE_WEST',
      nodeName: 'Node 3: West (Randstad)',
      availableChargeMw: 110,
      availableDischargeMw: 95,
      socPct: 60,
      dispatchedMwByBlock: [0, 0, 0, 0, 0, 0, 0, 0],
    },
    {
      nodeId: 'NODE_PORT',
      nodeName: 'Node 4: Port / Industrial',
      availableChargeMw: 130,
      availableDischargeMw: 115,
      socPct: 55,
      dispatchedMwByBlock: [0, 0, 0, 0, 0, 0, 0, 0],
    },
  ];
}

export function createInitialBrpState(scenario: WeatherScenario): BrpPortfolioState {
  const wholesaleDemand = [190, 180, 250, 260, 250, 275, 320, 220];
  const eProgram = TIME_BLOCKS.map((_, i) => {
    const windGen = Math.round(220 * scenario.windProfile[i]);
    const solarGen = Math.round(140 * scenario.solarProfile[i]);
    const gasGen = 110;
    return windGen + solarGen + gasGen - wholesaleDemand[i];
  });

  return {
    offshoreWindCapacityMw: 220,
    gasCcgtCapacityMw: 160,
    solarParkCapacityMw: 140,
    wholesaleCustomerDemandMw: wholesaleDemand,
    eProgramMw: eProgram,
    dayAheadClearedMw: [...eProgram],
    intradayNetMw: [0, 0, 0, 0, 0, 0, 0, 0],
    liveOverrideMw: 0,
  };
}

export function createInitialTsoState(): TsoReserveState {
  return {
    procuredFcrMw: 120,
    procuredAfrrMw: 280,
    reserveBudgetSpentEur: 42000,
    regulatedBudgetLimitEur: 95000,
    autoAfrrEnabled: true,
    manualMfrrdaActivatedMw: 0,
    systemFrequencyHz: 50.0,
    currentRegulationState: 1,
    liveImbalancePriceEurMwh: 88,
    liveSystemImbalanceMw: -18,
  };
}

/**
 * Step 6: End-of-Day Financial Settlement & Normalized Role KPI Scoring (0-100 pts)
 */
export function computeRoundSettlement(params: {
  dayNumber: number;
  role: PlayerRole;
  hemsResults: HemsSimulatedBlockResult[];
  contractType: RetailContractType;
  acceptedDsoFlexBonus: boolean;
  schedule: HemsBlockSchedule[];
  supplierState: SupplierState;
  cspGopacsProfitEur: number;
  cspSolvedCount: number;
  brpState: BrpPortfolioState;
  brpPassiveBalancingProfitEur: number;
  nodes: RegionalNodeState[];
  gopacsRequests: GopacsRequest[];
  tsoState: TsoReserveState;
  epexPrices: number[];
  seats?: MultiplayerSeat[];
  priorBatteryDegradationPct?: number;
  batteryCapacityKwh?: number;
}): RoundSettlementSummary {
  const {
    dayNumber,
    role,
    hemsResults,
    contractType,
    acceptedDsoFlexBonus,
    schedule,
    supplierState,
    cspGopacsProfitEur,
    cspSolvedCount,
    brpState,
    brpPassiveBalancingProfitEur,
    nodes,
    gopacsRequests,
    tsoState,
    epexPrices,
    seats = INITIAL_14_SEATS,
    priorBatteryDegradationPct = 0.2,
    batteryCapacityKwh = 15,
  } = params;

  const contract =
    RETAIL_CONTRACT_OFFERS.find((c) => c.id === contractType) || RETAIL_CONTRACT_OFFERS[1];

  let grossRevenueEur = 0;
  let grossCostsEur = 0;
  let taxesAndPenaltiesEur = 0;
  let flexAndGopacsBonusEur = 0;
  let kpiScore = 82;
  let kpiFormulaExplanation = '';
  let kpiBreakdown: RoundSettlementSummary['kpiBreakdown'] = [];

  if (role === 'END_USER') {
    const importBlocks = hemsResults.filter((r) => r.netGridKw > 0 && !r.fuseTripped);
    const exportBlocks = hemsResults.filter((r) => r.netGridKw < 0 && !r.fuseTripped);

    const totalImportKwh = importBlocks.reduce((acc, r) => acc + r.netGridKw * 3, 0);
    const totalExportKwh = exportBlocks.reduce((acc, r) => acc + Math.abs(r.netGridKw) * 3, 0);

    grossCostsEur = Number(
      importBlocks
        .reduce((acc, r) => acc + Math.max(0, r.blockCostEur - r.netGridKw * 3 * 0.13), 0)
        .toFixed(2)
    );
    const energyTax = Number((totalImportKwh * 0.13).toFixed(2));

    const exportCash = exportBlocks.reduce((acc, r) => acc - r.blockCostEur, 0);
    if (exportCash >= 0) {
      grossRevenueEur = Number(exportCash.toFixed(2));
    } else {
      taxesAndPenaltiesEur += Number(Math.abs(exportCash).toFixed(2));
    }
    taxesAndPenaltiesEur = Number((taxesAndPenaltiesEur + energyTax).toFixed(2));

    flexAndGopacsBonusEur = Number(
      ((contract.cspDailyBonusEur || 0) + (acceptedDsoFlexBonus ? 12.5 : 0)).toFixed(2)
    );

    const morningEvSoc = hemsResults[1]?.evSocPct ?? 75;
    const minTemp = Math.min(...hemsResults.map((r) => r.indoorTempC));
    const maxPeakKw = Math.max(...hemsResults.map((r) => r.absLoadKw));
    const laundryDone = schedule.some((s) => s.laundryOn);
    const anyTrip = hemsResults.some((r) => r.fuseTripped);

    const evPass = morningEvSoc >= 80;
    const tempPass = minTemp >= 19.0;
    const fusePass = !anyTrip && maxPeakKw <= 17.25;

    // Step 6 Formula: 50 pts (Comfort Targets Met: EV, Temp, Laundry, Fuse) + 50 pts (Cost Savings vs Passive Baseline -€18.50)
    const comfortPts =
      (evPass ? 15 : 0) +
      (tempPass ? 12 : 0) +
      (laundryDone ? 11 : 0) +
      (fusePass ? 12 : -13);
    const netDayCash =
      grossRevenueEur + flexAndGopacsBonusEur - grossCostsEur - taxesAndPenaltiesEur;
    const savingsVsPassiveBaseline = netDayCash - -18.5; // Passive baseline = -€18.50
    const costSavingsPts = Math.max(0, Math.min(50, Math.round((savingsVsPassiveBaseline / 26) * 50)));

    kpiScore = Math.max(10, Math.min(100, comfortPts + costSavingsPts));
    kpiFormulaExplanation = `50 pts Comfort (${Math.max(0, comfortPts)}/50) + 50 pts Cost Savings vs. Passive -€18.50 Baseline (${costSavingsPts}/50) · M_scale = 2,500 Homes`;

    kpiBreakdown = [
      {
        label: 'EV Morning Readiness (06:00)',
        valueText: `${morningEvSoc}% SoC`,
        targetText: '≥ 80% SoC',
        status: evPass ? 'PASS' : 'FAIL',
      },
      {
        label: 'Minimum Indoor Comfort Temp',
        valueText: `${minTemp.toFixed(1)}°C`,
        targetText: '≥ 19.0°C',
        status: tempPass ? 'PASS' : 'WARN',
      },
      {
        label: 'Main Fuse (3x25A) Peak Load & M_scale Impact',
        valueText: `${maxPeakKw.toFixed(2)} kW (${householdKwToClusterMw(maxPeakKw)} MW on Node East)`,
        targetText: '≤ 17.25 kW',
        status: fusePass ? 'PASS' : 'FAIL',
      },
      {
        label: 'Wet Appliances & Net Energy Flow',
        valueText: `${laundryDone ? '1/1 Run' : 'Missed'} (${totalImportKwh.toFixed(0)} kWh in / ${totalExportKwh.toFixed(0)} kWh out)`,
        targetText: '1 Block / Day',
        status: laundryDone ? 'PASS' : 'FAIL',
      },
    ];
  } else if (role === 'SUPPLIER') {
    const avgEpexEurKwh =
      epexPrices.reduce((a, b) => a + b, 0) / epexPrices.length / 1000;
    const retailMarginPerMwh =
      (supplierState.fixedRateEurKwh - avgEpexEurKwh) * 1000 +
      supplierState.terugleverKostenEurKwh * 220;
    const totalDeliveredMwh = Math.round((supplierState.activeHouseholds / 1000) * 11.5);
    grossRevenueEur = Math.round(totalDeliveredMwh * supplierState.fixedRateEurKwh * 1000);
    grossCostsEur = Math.round(totalDeliveredMwh * Math.max(0.04, avgEpexEurKwh) * 1000);
    taxesAndPenaltiesEur = Math.round(
      Math.abs(110 - supplierState.otcHedgedMwPerBlock) * 145
    );
    flexAndGopacsBonusEur = Math.round(
      supplierState.terugleverKostenEurKwh * 1000 * (totalDeliveredMwh * 0.18)
    );
    const marginPts = Math.max(0, Math.min(50, Math.round(retailMarginPerMwh * 0.25)));
    const sharePts = Math.max(0, Math.min(50, Math.round(supplierState.marketSharePct * 1.15)));
    kpiScore = Math.max(20, Math.min(100, marginPts + sharePts));
    kpiFormulaExplanation = `50 pts Net Margin per Customer (${marginPts}/50) + 50 pts Retained Market Share (${sharePts}/50)`;
    kpiBreakdown = [
      {
        label: 'Retail Market Share',
        valueText: `${supplierState.marketSharePct.toFixed(1)}% (${supplierState.activeHouseholds.toLocaleString()} Homes)`,
        targetText: '≥ 28.0% Share',
        status: supplierState.marketSharePct >= 28 ? 'PASS' : 'WARN',
      },
      {
        label: 'Net Retail Spread vs EPEX',
        valueText: `${retailMarginPerMwh >= 0 ? '+' : ''}€${Math.round(retailMarginPerMwh)}/MWh`,
        targetText: '> €25/MWh',
        status: retailMarginPerMwh > 25 ? 'PASS' : 'WARN',
      },
      {
        label: 'OTC Bilateral Hedge Coverage',
        valueText: `${supplierState.otcHedgedMwPerBlock} MW / Block`,
        targetText: '80–120 MW',
        status: supplierState.otcHedgedMwPerBlock >= 75 ? 'PASS' : 'WARN',
      },
    ];
  } else if (role === 'CSP') {
    grossRevenueEur = Math.round(cspGopacsProfitEur + 18500);
    grossCostsEur = Math.round(cspSolvedCount * 3200 + 6400);
    taxesAndPenaltiesEur = 1200;
    flexAndGopacsBonusEur = Math.round(cspSolvedCount * 4500);
    kpiScore = Math.min(100, 62 + cspSolvedCount * 16);
    kpiFormulaExplanation =
      '100 pts scaled against target daily return on VPP battery capacity (€/MW managed via GOPACS & TSO reserves)';
    kpiBreakdown = [
      {
        label: 'GOPACS Paired Orders Dispatched',
        valueText: `${cspSolvedCount} Balanced Pairs`,
        targetText: '≥ 1 Pair / Day',
        status: cspSolvedCount >= 1 ? 'PASS' : 'WARN',
      },
      {
        label: 'National Balance Neutrality (IDCONS)',
        valueText: '0.0 MW Net Deviation',
        targetText: '0.0 MW Required',
        status: 'PASS',
      },
      {
        label: 'VPP Fleet Average State of Charge',
        valueText: '54% SoC Ready',
        targetText: '30%–80% SoC',
        status: 'PASS',
      },
    ];
  } else if (role === 'BRP') {
    const avgEpex = epexPrices.reduce((a, b) => a + b, 0) / epexPrices.length;
    const totalMwh = brpState.dayAheadClearedMw.reduce((a, b) => a + Math.abs(b) * 3, 0);
    grossRevenueEur = Math.round(totalMwh * Math.max(45, avgEpex));
    grossCostsEur = Math.round(totalMwh * 34);
    flexAndGopacsBonusEur = Math.round(Math.max(0, brpPassiveBalancingProfitEur));
    taxesAndPenaltiesEur = Math.round(Math.max(0, -brpPassiveBalancingProfitEur) + 4200);
    const profitPts = Math.max(15, Math.min(70, Math.round(48 + brpPassiveBalancingProfitEur / 1200)));
    const accuracyPts = 27;
    kpiScore = Math.max(25, Math.min(100, profitPts + accuracyPts));
    kpiFormulaExplanation = `70 pts Net Trading Profit (${profitPts}/70) + 30 pts E-Program Forecast Accuracy (${accuracyPts}/30)`;
    kpiBreakdown = [
      {
        label: 'Day-Ahead E-Program Volume',
        valueText: `${totalMwh.toLocaleString()} MWh Cleared`,
        targetText: 'Balanced Portfolio',
        status: 'PASS',
      },
      {
        label: 'Passive Balancing & Imbalance PnL',
        valueText: `${brpPassiveBalancingProfitEur >= 0 ? '+' : ''}€${Math.round(brpPassiveBalancingProfitEur).toLocaleString()}`,
        targetText: 'Positive Spread',
        status: brpPassiveBalancingProfitEur >= 0 ? 'PASS' : 'WARN',
      },
      {
        label: 'Credit Margin & Regeltoestand Exposure',
        valueText: '98.4% Solvency',
        targetText: '≥ 90% Solvency',
        status: 'PASS',
      },
    ];
  } else if (role === 'DSO') {
    const unsolvedOverloads = gopacsRequests.filter(
      (r) => !r.solvedByPlayer && !r.solvedByCpu && r.remainingMw > 10
    ).length;
    grossRevenueEur = 68000;
    grossCostsEur = Math.round(
      gopacsRequests.reduce(
        (acc, r) =>
          acc + (r.solvedByPlayer || r.solvedByCpu ? (r.requiredMw * 3 * r.maxSpreadEurMwh) / 2 : 0),
        14000
      )
    );
    taxesAndPenaltiesEur = unsolvedOverloads * 25000;
    flexAndGopacsBonusEur = nodes.reduce((acc, n) => acc + n.upgradeLevel * 4500, 0);
    const uptimePts = Math.max(0, 60 - unsolvedOverloads * 30);
    const budgetPts = Math.max(10, Math.min(40, Math.round(((68000 - grossCostsEur) / 68000) * 40)));
    kpiScore = Math.max(15, Math.min(100, uptimePts + budgetPts));
    kpiFormulaExplanation = `60 pts Zero Transformer Blackouts (${uptimePts}/60) + 40 pts Regulated Budget Efficiency (${budgetPts}/40)`;
    kpiBreakdown = [
      {
        label: 'Regional Transformer Blackouts (>110% Load)',
        valueText: `${unsolvedOverloads} Tripped Substations`,
        targetText: '0 Tripped',
        status: unsolvedOverloads === 0 ? 'PASS' : 'FAIL',
      },
      {
        label: 'GOPACS Congestion Mitigation',
        valueText: `${gopacsRequests.length - unsolvedOverloads} / ${gopacsRequests.length} Resolved`,
        targetText: '100% Mitigated',
        status: unsolvedOverloads === 0 ? 'PASS' : 'WARN',
      },
      {
        label: 'Regional Connection Waiting List',
        valueText: `${nodes.reduce((a, n) => a + n.waitingListConnections, 0)} Industrial Requests`,
        targetText: '< 160 Queued',
        status: 'PASS',
      },
    ];
  } else {
    const freqDev = Math.abs(50.0 - tsoState.systemFrequencyHz);
    const freqSafe = freqDev <= 0.1;
    grossRevenueEur = tsoState.regulatedBudgetLimitEur;
    grossCostsEur = tsoState.reserveBudgetSpentEur;
    taxesAndPenaltiesEur = freqSafe ? 4500 : 48000;
    flexAndGopacsBonusEur = tsoState.autoAfrrEnabled ? 11000 : 0;
    const freqPts = freqSafe ? 60 : Math.max(20, Math.round(60 - freqDev * 180));
    const costPts =
      tsoState.reserveBudgetSpentEur <= tsoState.regulatedBudgetLimitEur ? 36 : 18;
    kpiScore = Math.max(25, Math.min(100, freqPts + costPts));
    kpiFormulaExplanation = `60 pts Frequency Stability 49.90–50.10 Hz (${freqPts}/60) + 40 pts Balancing Cost Efficiency (${costPts}/40)`;
    kpiBreakdown = [
      {
        label: 'National 380 kV Grid Frequency (K_f = 1,000 MW/Hz)',
        valueText: `${tsoState.systemFrequencyHz.toFixed(3)} Hz`,
        targetText: '49.900 – 50.100 Hz',
        status: freqSafe ? 'PASS' : 'WARN',
      },
      {
        label: 'ACM Regulated Reserve Budget',
        valueText: `€${tsoState.reserveBudgetSpentEur.toLocaleString()} / €${tsoState.regulatedBudgetLimitEur.toLocaleString()}`,
        targetText: 'Within ACM Cap',
        status: tsoState.reserveBudgetSpentEur <= tsoState.regulatedBudgetLimitEur ? 'PASS' : 'WARN',
      },
      {
        label: 'System Regulation State Stability',
        valueText: `Regeltoestand ${tsoState.currentRegulationState > 0 ? '+' : ''}${tsoState.currentRegulationState}`,
        targetText: 'Zero National Blackouts',
        status: 'PASS',
      },
    ];
  }

  // Compute full battery cycles completed this round and 0.1% degradation per full cycle
  const rawCycledKwh = hemsResults.reduce(
    (acc, r) =>
      acc + Math.abs(r.batteryKw) * 3 + (r.evKw < 0 ? Math.abs(r.evKw) * 3 : 0),
    0
  );
  const fullCycleThroughputKwh = Math.max(10, batteryCapacityKwh * 2);
  const batteryCyclesThisRound = Math.max(
    1,
    Math.round(
      rawCycledKwh / fullCycleThroughputKwh +
        (role === 'CSP' ? cspSolvedCount : 0)
    )
  );
  // Degradation Rate increases by 0.1% per full cycle
  const batteryDegradationPct = Number(
    (priorBatteryDegradationPct + batteryCyclesThisRound * 0.1).toFixed(1)
  );
  // Each 0.1% of unmaintained battery degradation penalizes Role KPI Score by 1 pt
  const degradationKpiImpact = -Math.round(batteryDegradationPct * 10);
  kpiScore = Math.max(10, Math.min(100, kpiScore + degradationKpiImpact));

  const netCashflowEur = Number(
    (grossRevenueEur + flexAndGopacsBonusEur - grossCostsEur - taxesAndPenaltiesEur).toFixed(2)
  );

  // Build 14-Seat Hybrid Leaderboard
  const leaderboard = seats
    .slice(0, 8)
    .map((seat, idx) => {
      if (seat.role === role && idx === seats.findIndex((s) => s.role === role)) {
        return {
          seatId: seat.seatId,
          name: `YOU (${seat.label})`,
          role: seat.role,
          isPlayer: true,
          isHumanSeat: true,
          kpiScore,
          netProfitEur: netCashflowEur,
        };
      }
      const jitter = ((dayNumber * 7 + seat.kpiScore + idx) % 9) - 4;
      return {
        seatId: seat.seatId,
        name: `${seat.playerName} (${seat.seatId})`,
        role: seat.role,
        isPlayer: false,
        isHumanSeat: seat.isHuman,
        kpiScore: Math.max(45, Math.min(97, seat.kpiScore + jitter)),
        netProfitEur: seat.netProfitEur,
      };
    })
    .sort((a, b) => b.kpiScore - a.kpiScore);

  return {
    dayNumber,
    role,
    grossRevenueEur,
    grossCostsEur,
    taxesAndPenaltiesEur,
    flexAndGopacsBonusEur,
    netCashflowEur,
    kpiScore,
    kpiPassed: kpiScore >= 65,
    kpiFormulaExplanation,
    batteryCyclesThisRound,
    batteryDegradationPct,
    degradationKpiImpact,
    kpiBreakdown,
    leaderboard,
  };
}

/**
 * Generates a realistic 4-day rolling historical baseline per role so the 5-day
 * HistoricalPerformanceChart in the Round Summary modal always shows a complete
 * 5-day trend (prior 4 benchmark days + current settled rounds).
 */
export function createBaselineHistoricalPerformance(
  role: PlayerRole
): HistoricalDayPerformance[] {
  const cashflowByRole: Record<PlayerRole, number[]> = {
    END_USER: [-6.4, 2.1, -3.8, 5.6],
    SUPPLIER: [18400, -9200, 26500, 31800],
    CSP: [14200, 21500, 18900, 29400],
    BRP: [32500, -14800, 41200, 53600],
    DSO: [-18500, -14200, -9800, -6400],
    TSO: [-46000, -39500, -35200, -31000],
  };

  const kpiByRole: Record<PlayerRole, number[]> = {
    END_USER: [64, 72, 68, 79],
    SUPPLIER: [69, 61, 76, 82],
    CSP: [71, 77, 74, 85],
    BRP: [73, 58, 79, 86],
    DSO: [66, 72, 78, 83],
    TSO: [72, 76, 81, 87],
  };

  const labels = ['D-4 Hist', 'D-3 Hist', 'D-2 Hist', 'D-1 Hist'];
  const cashList = cashflowByRole[role] || cashflowByRole.END_USER;
  const kpiList = kpiByRole[role] || kpiByRole.END_USER;

  return labels.map((dayLabel, idx) => ({
    dayLabel,
    dayNumber: idx - 3,
    scenarioTitle: `Historical Benchmark ${dayLabel}`,
    role,
    netCashflowEur: cashList[idx],
    kpiScore: kpiList[idx],
    isSimulatedBaseline: true,
  }));
}

