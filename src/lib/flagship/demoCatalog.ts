import {
  INDUSTRY_BY_ID,
  INDUSTRY_CATEGORIES,
  INDUSTRY_CATEGORIES_BY_ID,
  INDUSTRY_REGISTRY,
  INDUSTRY_REGISTRY_STATS,
} from "@/lib/industries/registry";
import {
  PLATFORM_CHANNELS,
  SINGLE_PLATFORM_CHANNEL_AVAILABILITY,
  type PlatformChannel,
} from "@/lib/plans";

export type BusinessObjectiveId =
  | "inquiries"
  | "appointments"
  | "crm"
  | "followups"
  | "orders_tasks"
  | "coordination";

export type WorkspaceModuleId =
  | "overview"
  | "inbox"
  | "ai-workforce"
  | "crm"
  | "calendar"
  | "automation"
  | "orders-tasks"
  | "analytics";

export interface DemoWorkflowStep {
  readonly id: string;
  readonly stage: string;
  readonly module: string;
  readonly actionSummary: string;
  readonly guardNote: string;
}

export interface DemoIndustryScenario {
  readonly id: string;
  readonly registryIndustryId: string;
  readonly shortLabel: string;
  readonly categoryLabel: string;
  readonly sampleBusinessName: string;
  readonly sampleCustomerName: string;
  readonly inquiryMessage: string;
  readonly inquiryIntent: string;
  readonly aiPreparedReply: string;
  readonly humanTakeoverReply: string;
  readonly knowledgeFacts: readonly string[];
  readonly safetyGuardrail: string;
  readonly calendarSlots: readonly { label: string; staffOrResource: string; status: "Open" | "Busy" | "Hold" }[];
  readonly crmRecord: { contact: string; stage: string; source: string; nextFollowUp: string };
  readonly automationRule: { trigger: string; condition: string; action: string };
  readonly workflowSteps: readonly DemoWorkflowStep[];
  readonly accentHex: string;
  readonly accentSecondaryHex: string;
  readonly publicIndustryHref: string;
}

export const BUSINESS_OBJECTIVES: readonly {
  readonly id: BusinessObjectiveId;
  readonly label: string;
  readonly detail: string;
  readonly highlightedModule: WorkspaceModuleId;
}[] = [
  {
    id: "inquiries",
    label: "Handle customer inquiries",
    detail: "Answer questions from verified business services and policies",
    highlightedModule: "ai-workforce",
  },
  {
    id: "appointments",
    label: "Coordinate appointments",
    detail: "Check real calendar availability and prevent double bookings",
    highlightedModule: "calendar",
  },
  {
    id: "crm",
    label: "Organize customers and leads",
    detail: "Link every conversation to clean, deduplicated CRM profiles",
    highlightedModule: "crm",
  },
  {
    id: "followups",
    label: "Automate follow-ups",
    detail: "Run confirmation and reminder workflows within policy rules",
    highlightedModule: "automation",
  },
  {
    id: "orders_tasks",
    label: "Manage orders and tasks",
    detail: "Assign follow-up work and track orders beside customer threads",
    highlightedModule: "orders-tasks",
  },
  {
    id: "coordination",
    label: "Improve team coordination",
    detail: "Pause AI per thread in one click and collaborate with internal notes",
    highlightedModule: "inbox",
  },
];

export const FEATURED_CONFIG_INDUSTRIES: readonly {
  readonly id: string;
  readonly label: string;
  readonly registryId: string;
}[] = [
  { id: "beauty-salons", label: "Beauty and salons", registryId: "hair-salon" },
  { id: "dental-clinics", label: "Dental and wellness", registryId: "dental-clinic" },
  { id: "gyms-fitness", label: "Fitness", registryId: "gym" },
  { id: "real-estate", label: "Real estate", registryId: "real-estate-agency" },
  { id: "hospitality", label: "Hospitality", registryId: "hotel" },
  { id: "restaurants", label: "Restaurants", registryId: "restaurant" },
  { id: "education", label: "Education", registryId: "school" },
];

export const AUTHORED_SCENARIOS: Record<string, DemoIndustryScenario> = {
  "beauty-salons": {
    id: "beauty-salons",
    registryIndustryId: "hair-salon",
    shortLabel: "Beauty & Salons",
    categoryLabel: "Beauty & Personal Care",
    sampleBusinessName: "Northside Hair & Color Studio (Sample)",
    sampleCustomerName: "Claire Bennett",
    inquiryMessage: "Hi! I'd like to book an appointment for cut and gloss this Saturday. What times are available?",
    inquiryIntent: "Appointment request · Stylist schedule check",
    aiPreparedReply:
      "Hi Claire! We have Saturday openings with Aria at 11:30 AM and 2:15 PM (90 min session). Free cancellation applies up to 24 hours ahead — which window suits you best?",
    humanTakeoverReply:
      "Hi Claire, this is Maya at the front desk — I've placed a temporary hold on 2:15 PM for you and attached our colour prep checklist.",
    knowledgeFacts: [
      "Cut & Gloss service duration: 90 minutes with 15-minute chair buffer",
      "Cancellation notice window: 24 hours prior to appointment",
      "First-time gloss guests receive a pre-visit patch policy note",
    ],
    safetyGuardrail: "Standard service policy: never quote unlisted custom dye pricing without staff confirmation.",
    calendarSlots: [
      { label: "Sat · 10:00 AM", staffOrResource: "Chair 01 · Aria K.", status: "Busy" },
      { label: "Sat · 11:30 AM", staffOrResource: "Chair 01 · Aria K.", status: "Open" },
      { label: "Sat · 2:15 PM", staffOrResource: "Chair 02 · Samira N.", status: "Hold" },
    ],
    crmRecord: {
      contact: "Claire Bennett (Sample)",
      stage: "Booking Qualified",
      source: "Web Chat Widget",
      nextFollowUp: "Pre-visit prep note queued 24h before appointment",
    },
    automationRule: {
      trigger: "When appointment reservation is confirmed",
      condition: "Service duration >= 60 min",
      action: "Create stylist prep task & schedule 24h confirmation reminder",
    },
    workflowSteps: [
      {
        id: "intake",
        stage: "Customer Inquiry",
        module: "Unified Inbox",
        actionSummary: "Incoming Saturday appointment question arrives with thread history.",
        guardNote: "Channel normalized and matched against existing contacts.",
      },
      {
        id: "knowledge",
        stage: "Service Knowledge",
        module: "Knowledge Base",
        actionSummary: "Retrieves 90-minute duration and 24-hour studio cancellation rules.",
        guardNote: "Only approved salon policies are cited.",
      },
      {
        id: "calendar",
        stage: "Stylist Availability",
        module: "Calendar & Bookings",
        actionSummary: "Checks synced calendar availability and reserves conflict-free chair times.",
        guardNote: "PostgreSQL exclusion constraint prevents overlapping slot commits.",
      },
      {
        id: "crm",
        stage: "Customer Record",
        module: "CRM & Leads",
        actionSummary: "Updates client visit stage and links inquiry transcript to contact.",
        guardNote: "Duplicate phone/email detection prevents split profiles.",
      },
      {
        id: "followup",
        stage: "Follow-up & Takeover Ready",
        module: "Workflow Automation",
        actionSummary: "Queues reminder checklist while keeping 1-click staff override active.",
        guardNote: "Staff can pause AI replies at any point.",
      },
    ],
    accentHex: "#F472B6",
    accentSecondaryHex: "#F2D6A0",
    publicIndustryHref: "/industries/beauty-salons",
  },
  "dental-clinics": {
    id: "dental-clinics",
    registryIndustryId: "dental-clinic",
    shortLabel: "Dental Clinics",
    categoryLabel: "Healthcare & Medical",
    sampleBusinessName: "Harborview Dental Care (Sample)",
    sampleCustomerName: "Daniel Morales",
    inquiryMessage: "Hello, can I reschedule my routine hygiene cleaning to Friday afternoon?",
    inquiryIntent: "Administrative scheduling · Hygiene chair check",
    aiPreparedReply:
      "We can reschedule your routine hygiene cleaning on Friday at 2:15 PM or 4:00 PM. Please note our receptionist handles scheduling and non-clinical admin only — which time works best?",
    humanTakeoverReply:
      "Hi Daniel, this is Priya at the clinic desk. I've updated your routine cleaning request and can also verify your clinic arrival instructions here.",
    knowledgeFacts: [
      "Routine hygiene window: 45 minutes + room turnover buffer",
      "Administrative boundary: symptoms and clinical advice route immediately to clinic staff",
      "Non-clinical pre-arrival checklist shared after slot confirmation",
    ],
    safetyGuardrail: "Healthcare boundary: administrative scheduling only — never provide medical/dental diagnosis.",
    calendarSlots: [
      { label: "Fri · 11:00 AM", staffOrResource: "Hygiene Bay A", status: "Busy" },
      { label: "Fri · 2:15 PM", staffOrResource: "Hygiene Bay B", status: "Open" },
      { label: "Fri · 4:00 PM", staffOrResource: "Hygiene Bay A", status: "Open" },
    ],
    crmRecord: {
      contact: "Daniel Morales (Sample)",
      stage: "Reschedule Requested",
      source: "Verified Business Email",
      nextFollowUp: "Reception desk confirmation & arrival note",
    },
    automationRule: {
      trigger: "When clinical question keywords appear in message",
      condition: "Topic classified outside administrative scheduling",
      action: "Pause auto-reply & assign urgent front-desk escalation task",
    },
    workflowSteps: [
      {
        id: "intake",
        stage: "Administrative Inquiry",
        module: "Unified Inbox",
        actionSummary: "Screens incoming rescheduling message and verifies administrative scope.",
        guardNote: "Non-clinical intake boundaries enforced before drafting.",
      },
      {
        id: "schedule",
        stage: "Clinic Scheduling Info",
        module: "Knowledge Base",
        actionSummary: "Applies routine hygiene block rules and clinic operating hours.",
        guardNote: "Clinical questions escalate immediately to front desk.",
      },
      {
        id: "review",
        stage: "Staff Review & Safety Gate",
        module: "Human Team",
        actionSummary: "Flags any symptom mention for immediate human review before booking.",
        guardNote: "No automated medical interpretation performed.",
      },
      {
        id: "coordination",
        stage: "Appointment Coordination",
        module: "Calendar & Bookings",
        actionSummary: "Reserves open hygiene chair slot cleanly via synced clinic calendar.",
        guardNote: "Conflict checks run before slot confirmation.",
      },
    ],
    accentHex: "#67E8F9",
    accentSecondaryHex: "#A5E8CF",
    publicIndustryHref: "/industries/dental-clinics",
  },
  "gyms-fitness": {
    id: "gyms-fitness",
    registryIndustryId: "gym",
    shortLabel: "Gyms & Fitness",
    categoryLabel: "Fitness & Wellness",
    sampleBusinessName: "Ironwood Movement Club (Sample)",
    sampleCustomerName: "Tariq Al-Mansoor",
    inquiryMessage: "Hey! Do you offer a 7-day trial pass or evening conditioning classes this week?",
    inquiryIntent: "Trial inquiry · Timetable & intro capacity",
    aiPreparedReply:
      "We offer a 7-day visitor trial with evening classes at 6:00 PM (Kettlebell Strength, 4 spots open) and 7:30 PM (Mobility). Would you like me to hold a spot for tonight?",
    humanTakeoverReply:
      "Hey Tariq, Coach Sam here — I've held your spot for tonight's 6:00 PM class and added our digital liability waiver link.",
    knowledgeFacts: [
      "Trial pass access: 7 days across open floor & scheduled group sessions",
      "Class capacity limits checked before trial hold",
      "Digital liability waiver checklist linked before first visit",
    ],
    safetyGuardrail: "Wellness safety: escalate injury-specific training requests to certified coaches.",
    calendarSlots: [
      { label: "Thu · 6:00 PM", staffOrResource: "Coach M. · 4 open spots", status: "Hold" },
      { label: "Thu · 7:30 PM", staffOrResource: "Coach R. · 7 open spots", status: "Open" },
      { label: "Sat · 9:30 AM", staffOrResource: "Intro Assessment", status: "Open" },
    ],
    crmRecord: {
      contact: "Tariq Al-Mansoor (Sample)",
      stage: "Trial Session Scheduled",
      source: "Web Chat Widget",
      nextFollowUp: "Post-first-visit coach check-in task",
    },
    automationRule: {
      trigger: "When prospect books a trial class",
      condition: "Pre-visit waiver status is incomplete",
      action: "Send non-clinical digital waiver link and assign coach intro task",
    },
    workflowSteps: [
      {
        id: "intake",
        stage: "Trial Inquiry",
        module: "Unified Inbox",
        actionSummary: "Captures evening class and trial pass question cleanly.",
        guardNote: "Links thread to new or deduplicated prospect profile.",
      },
      {
        id: "timetable",
        stage: "Timetable & Capacity",
        module: "Calendar & Bookings",
        actionSummary: "Checks open coach capacity across tonight's class schedule.",
        guardNote: "Prevents overbooking full group classes.",
      },
      {
        id: "waiver",
        stage: "Trial Coordination",
        module: "Intake Checklists",
        actionSummary: "Shares digital waiver link and books intro orientation.",
        guardNote: "Tracks submission inside customer record.",
      },
      {
        id: "crm",
        stage: "Lead Record & Follow-up",
        module: "CRM & Automation",
        actionSummary: "Creates member trial card with 48-hour follow-up reminder.",
        guardNote: "Stale-lead detection flags missed follow-ups.",
      },
    ],
    accentHex: "#34D399",
    accentSecondaryHex: "#FBBF24",
    publicIndustryHref: "/industries/gyms-fitness",
  },
  "real-estate": {
    id: "real-estate",
    registryIndustryId: "real-estate-agency",
    shortLabel: "Real Estate",
    categoryLabel: "Real Estate & Property",
    sampleBusinessName: "Keystone Residential Advisory (Sample)",
    sampleCustomerName: "Elena Novak",
    inquiryMessage: "Is the 3-bedroom residence on Oakridge Avenue still open for viewings this Saturday?",
    inquiryIntent: "Property inquiry · Agent viewing schedule",
    aiPreparedReply:
      "Oakridge Avenue #402 is currently accepting weekend viewings on Saturday at 11:00 AM and 2:30 PM. Would you like me to reserve a private walkthrough slot with the listing advisor?",
    humanTakeoverReply:
      "Hi Elena, Jordan (Listing Advisor) here — Saturday 11:00 AM is reserved for you, and I've noted your parking inquiry for the tour.",
    knowledgeFacts: [
      "Property specifics pulled exclusively from approved listing sheets",
      "Legal, escrow, and contract negotiations require licensed advisor takeover",
      "Prospect move-in window logged directly to CRM deal stage",
    ],
    safetyGuardrail: "Advisory boundary: share approved property facts only — never give legal or financing commitments.",
    calendarSlots: [
      { label: "Sat · 11:00 AM", staffOrResource: "Agent Jordan R.", status: "Hold" },
      { label: "Sat · 1:00 PM", staffOrResource: "Agent Jordan R.", status: "Busy" },
      { label: "Sat · 2:30 PM", staffOrResource: "Agent Jordan R.", status: "Open" },
    ],
    crmRecord: {
      contact: "Elena Novak (Sample)",
      stage: "Viewing Coordinated",
      source: "Verified Business Email",
      nextFollowUp: "Post-viewing advisor feedback task",
    },
    automationRule: {
      trigger: "When property viewing is scheduled",
      condition: "Listing pipeline = Active Residential",
      action: "Assign listing advisor follow-up task and log CRM timeline event",
    },
    workflowSteps: [
      {
        id: "inquiry",
        stage: "Property Inquiry",
        module: "Unified Inbox",
        actionSummary: "Identifies property listing ID and buyer viewing timeframe.",
        guardNote: "Keeps buyer requirements tied to CRM profile.",
      },
      {
        id: "facts",
        stage: "Customer Preferences",
        module: "Knowledge Base",
        actionSummary: "Pulls verified property highlights without speculative claims.",
        guardNote: "Regulated contract terms route directly to advisor.",
      },
      {
        id: "agent",
        stage: "Agent Availability",
        module: "Calendar Sync",
        actionSummary: "Checks advisor Outlook & Google busy slots before proposing viewings.",
        guardNote: "Overlap checks keep agent calendar clean.",
      },
      {
        id: "crm",
        stage: "Lead Management",
        module: "CRM & Tasks",
        actionSummary: "Advances buyer card and schedules advisor walkthrough checklist.",
        guardNote: "Full activity trace visible to team.",
      },
    ],
    accentHex: "#FBBF24",
    accentSecondaryHex: "#67E8F9",
    publicIndustryHref: "/industries/real-estate",
  },
};

export function resolveScenarioForSelection(industryKey: string): DemoIndustryScenario {
  if (AUTHORED_SCENARIOS[industryKey]) {
    return AUTHORED_SCENARIOS[industryKey];
  }
  const featured = FEATURED_CONFIG_INDUSTRIES.find((entry) => entry.id === industryKey);
  const byReg = INDUSTRY_BY_ID[featured?.registryId ?? industryKey];
  if (!byReg) {
    return AUTHORED_SCENARIOS["beauty-salons"];
  }

  // Keep authored examples for their exact business types; other types use registry-backed samples.
  if (byReg.id === "hair-salon") {
    return {
      ...AUTHORED_SCENARIOS["beauty-salons"],
      id: byReg.id,
      registryIndustryId: byReg.id,
      shortLabel: byReg.label,
      categoryLabel: INDUSTRY_CATEGORIES_BY_ID[byReg.categoryId]?.label ?? "Service Business",
      sampleBusinessName: `Northside ${byReg.label} (Sample)`,
      safetyGuardrail: byReg.safetyBoundaries[0] ?? AUTHORED_SCENARIOS["beauty-salons"].safetyGuardrail,
      knowledgeFacts: byReg.recommendedKnowledgeCategories.slice(0, 3),
    };
  }
  if (byReg.id === "dental-clinic") {
    return {
      ...AUTHORED_SCENARIOS["dental-clinics"],
      id: byReg.id,
      registryIndustryId: byReg.id,
      shortLabel: byReg.label,
      categoryLabel: INDUSTRY_CATEGORIES_BY_ID[byReg.categoryId]?.label ?? "Healthcare & Medical",
      sampleBusinessName: `Harborview ${byReg.label} (Sample)`,
      safetyGuardrail: byReg.safetyBoundaries[0] ?? AUTHORED_SCENARIOS["dental-clinics"].safetyGuardrail,
      knowledgeFacts: byReg.recommendedKnowledgeCategories.slice(0, 3),
    };
  }
  if (byReg.id === "gym") {
    return {
      ...AUTHORED_SCENARIOS["gyms-fitness"],
      id: byReg.id,
      registryIndustryId: byReg.id,
      shortLabel: byReg.label,
      categoryLabel: INDUSTRY_CATEGORIES_BY_ID[byReg.categoryId]?.label ?? "Fitness & Wellness",
      sampleBusinessName: `Ironwood ${byReg.label} (Sample)`,
      safetyGuardrail: byReg.safetyBoundaries[0] ?? AUTHORED_SCENARIOS["gyms-fitness"].safetyGuardrail,
      knowledgeFacts: byReg.recommendedKnowledgeCategories.slice(0, 3),
    };
  }

  const catLabel = INDUSTRY_CATEGORIES_BY_ID[byReg.categoryId]?.label ?? "Service Business";
  const followUp = byReg.verifiedWorkflowRecommendations[0] ?? "Ask a teammate to review the inquiry";
  const guardrail = byReg.safetyBoundaries[0] ?? "Route unlisted exceptions to staff.";
  const knowledge = byReg.recommendedKnowledgeCategories.slice(0, 3);
  const workflowSteps: DemoWorkflowStep[] = [
    { id: "intake", stage: "Customer inquiry", module: "Unified Inbox", actionSummary: `Receive an example question about ${byReg.label.toLowerCase()} services.`, guardNote: "Example messages stay in this browser." },
    { id: "knowledge", stage: "Check business knowledge", module: "Knowledge Base", actionSummary: `Look up ${knowledge[0] ?? "approved business policies"} in the sample workspace.`, guardNote: guardrail },
    { id: "availability", stage: "Check availability", module: "Calendar", actionSummary: "Compare example consultation slots with the sample team's availability.", guardNote: "This preview creates no reservation." },
    { id: "record", stage: "Organize the inquiry", module: "CRM", actionSummary: "Review the example inquiry and its contact record together.", guardNote: "The contact is synthetic." },
    { id: "handoff", stage: "Agree the next step", module: "Workflow Automation", actionSummary: followUp, guardNote: "A teammate can review or take over." },
  ];
  return {
    id: industryKey,
    registryIndustryId: byReg.id,
    shortLabel: byReg.label,
    categoryLabel: catLabel,
    sampleBusinessName: `${byReg.label} Workspace (Sample)`,
    sampleCustomerName: "Alex Rivera",
    inquiryMessage: `Hi! Can you share available consultation times and service details for your ${byReg.label.toLowerCase()} team this week?`,
    inquiryIntent: `${byReg.label} inquiry · Scheduling & knowledge lookup`,
    aiPreparedReply: `Thanks for reaching out to our ${byReg.label.toLowerCase()} team! Based on our verified workspace catalog, we have openings Thursday at 11:00 AM and Friday at 2:30 PM. Which works best?`,
    humanTakeoverReply: `Hi Alex, a teammate has stepped in to handle your ${byReg.label.toLowerCase()} request personally and confirm the next step.`,
    knowledgeFacts: byReg.recommendedKnowledgeCategories.slice(0, 3),
    safetyGuardrail: guardrail,
    calendarSlots: [
      { label: "Thu · 11:00 AM", staffOrResource: `${byReg.label} Advisor`, status: "Open" },
      { label: "Thu · 2:00 PM", staffOrResource: `${byReg.label} Advisor`, status: "Busy" },
      { label: "Fri · 2:30 PM", staffOrResource: `${byReg.label} Advisor`, status: "Open" },
    ],
    crmRecord: {
      contact: "Alex Rivera (Sample)",
      stage: "Qualified Inquiry",
      source: "Web Chat Widget",
      nextFollowUp: byReg.verifiedWorkflowRecommendations[0] ?? "Follow-up task scheduled",
    },
    automationRule: {
      trigger: `When a new ${byReg.label.toLowerCase()} inquiry arrives`,
      condition: "Industry policy & calendar check verified",
      action: byReg.verifiedWorkflowRecommendations[0] ?? "Send confirmation and assign follow-up task",
    },
    workflowSteps,
    accentHex: "#34D399",
    accentSecondaryHex: "#67E8F9",
    publicIndustryHref: byReg.publicRoute ?? "/industries",
  };
}

export function formatChannelMeta(channel: PlatformChannel) {
  const info = SINGLE_PLATFORM_CHANNEL_AVAILABILITY[channel];
  return {
    channel,
    label: info.label,
    available: info.available,
    statusLabel: info.statusLabel,
    detail: info.detail,
  };
}

export const ALL_CHANNEL_OPTIONS = PLATFORM_CHANNELS.map(formatChannelMeta);
export const VERIFIED_INDUSTRY_COUNTS = INDUSTRY_REGISTRY_STATS;
export const VERIFIED_CATEGORIES = INDUSTRY_CATEGORIES;
export const VERIFIED_INDUSTRIES = INDUSTRY_REGISTRY;
