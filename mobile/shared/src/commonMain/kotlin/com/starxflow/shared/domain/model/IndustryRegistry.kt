// AUTO-GENERATED FILE — DO NOT EDIT MANUALLY.
// Source of truth: src/lib/industries/registry.ts & templates.ts
// Regenerate via: npx tsx scripts/sync-mobile-industries.ts

package com.starxflow.shared.domain.model

import kotlin.math.abs
import kotlin.math.min

data class IndustryCategoryModel(
    val id: String,
    val label: String,
    val description: String,
    val order: Int
)

data class IndustryPresetModel(
    val id: String,
    val categoryId: String,
    val label: String,
    val alternativeNames: List<String> = emptyList(),
    val aliases: List<String> = emptyList(),
    val legacyIds: List<String> = emptyList(),
    val templateId: String,
    val templateVersion: String,
    val suggestedQuestions: List<String> = emptyList()
)

object IndustryRegistry {
    val categories: List<IndustryCategoryModel> = listOf(
        IndustryCategoryModel(id = "beauty-personal-care", label = "Beauty & Personal Care", description = "Salons, barbershops, beauty studios, nail care, aesthetics, and body art.", order = 1),
        IndustryCategoryModel(id = "healthcare-medical", label = "Healthcare & Medical", description = "Clinics, hospitals, dental, vision, diagnostics, pharmacy, therapy, and care.", order = 2),
        IndustryCategoryModel(id = "fitness-wellness", label = "Fitness & Wellness", description = "Gyms, movement studios, personal coaching, spas, massage, and nutrition.", order = 3),
        IndustryCategoryModel(id = "automotive", label = "Automotive", description = "Dealerships, detailing, workshops, repair garages, rentals, and EV care.", order = 4),
        IndustryCategoryModel(id = "education-training", label = "Education & Training", description = "Schools, universities, coaching institutes, tuition, vocational and language academies.", order = 5),
        IndustryCategoryModel(id = "food-beverage", label = "Food & Beverage", description = "Restaurants, cafés, bakeries, cloud kitchens, catering, and food delivery.", order = 6),
        IndustryCategoryModel(id = "retail-ecommerce", label = "Retail & E-commerce", description = "Physical stores, online shops, apparel, electronics, grocery, and wholesale.", order = 7),
        IndustryCategoryModel(id = "real-estate-property", label = "Real Estate & Property", description = "Agencies, property management, construction, architecture, and interior design.", order = 8),
        IndustryCategoryModel(id = "professional-services", label = "Professional Services", description = "Consultancies, law, accounting, tax, financial advisory, insurance, and recruitment.", order = 9),
        IndustryCategoryModel(id = "technology-digital-services", label = "Technology & Digital Services", description = "Software, SaaS, AI agencies, IT support, marketing, creative, and cybersecurity.", order = 10),
        IndustryCategoryModel(id = "hospitality-tourism", label = "Hospitality & Tourism", description = "Hotels, resorts, guest houses, hostels, travel agencies, tours, and holiday stays.", order = 11),
        IndustryCategoryModel(id = "home-field-services", label = "Home & Field Services", description = "Plumbing, electrical, HVAC, cleaning, pest control, renovation, and moving.", order = 12),
        IndustryCategoryModel(id = "events-entertainment", label = "Events & Entertainment", description = "Event planning, weddings, photography, venues, studios, gaming, and sports clubs.", order = 13),
        IndustryCategoryModel(id = "manufacturing-industrial", label = "Manufacturing & Industrial", description = "Factories, industrial machinery, textiles, electronics, food processing, and B2B plants.", order = 14),
        IndustryCategoryModel(id = "logistics-transportation", label = "Logistics & Transportation", description = "Freight, courier, shipping, warehousing, fleet operations, and supply chain.", order = 15),
        IndustryCategoryModel(id = "agriculture-environment", label = "Agriculture & Environment", description = "Farming, AgriTech, dairy, nurseries, agricultural equipment, and clean energy.", order = 16),
        IndustryCategoryModel(id = "media-communications", label = "Media & Communications", description = "Publishing, news, creators, advertising, PR, and broadcasting studios.", order = 17),
        IndustryCategoryModel(id = "nonprofits-organizations", label = "Nonprofits & Organizations", description = "NGOs, charities, community groups, associations, and public service bodies.", order = 18),
        IndustryCategoryModel(id = "other", label = "Other", description = "General businesses, solo professionals, freelancers, and unique custom verticals.", order = 19)
    )

    val industries: List<IndustryPresetModel> = listOf(
        IndustryPresetModel(
            id = "hair-salon",
            categoryId = "beauty-personal-care",
            label = "Hair Salon",
            alternativeNames = listOf("Hairdresser", "Hair Studio", "Styling Salon"),
            aliases = listOf("haircut", "hair stylist", "balayage", "coloring", "blowout", "hairdressers", "salons"),
            legacyIds = listOf("Salon", "Hair & Beauty Salon", "Beauty & Salons", "Hair Salons & Beauty Studios", "Salons & Aesthetics"),
            templateId = "hair-salon",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What haircut and coloring services do you offer?", "How much does a wash, cut, and blow-dry cost?", "Do I need a patch test before hair coloring?", "Can I book an appointment with a senior stylist tomorrow?")
        ),
        IndustryPresetModel(
            id = "barbershop",
            categoryId = "beauty-personal-care",
            label = "Barbershop",
            alternativeNames = listOf("Barber Shop", "Men Grooming Lounge", "Barbers & Hair Salons"),
            aliases = listOf("barber", "fade", "beard trim", "hot towel shave", "mens haircut"),
            legacyIds = listOf("barber", "Barbers & Hair Salons"),
            templateId = "hair-salon",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What haircut and color services do you offer?", "Do new clients need a patch test before coloring?", "Can I book an appointment tomorrow afternoon?", "What is your deposit and cancellation policy?")
        ),
        IndustryPresetModel(
            id = "beauty-parlour",
            categoryId = "beauty-personal-care",
            label = "Beauty Parlour",
            alternativeNames = listOf("Beauty Salon", "Beauty Studio", "Beauty Parlor"),
            aliases = listOf("facial", "waxing", "threading", "bridal package", "beauty parlor", "skincare", "parlor", "parlour"),
            legacyIds = listOf("Beauty & Wellness", "Hair & Beauty Salons"),
            templateId = "hair-salon",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What haircut and color services do you offer?", "Do new clients need a patch test before coloring?", "Can I book an appointment tomorrow afternoon?", "What is your deposit and cancellation policy?")
        ),
        IndustryPresetModel(
            id = "nail-salon",
            categoryId = "beauty-personal-care",
            label = "Nail Salon",
            alternativeNames = listOf("Nail Studio", "Manicure & Pedicure Bar"),
            aliases = listOf("manicure", "pedicure", "gel nails", "acrylics", "nail art"),
            legacyIds = emptyList(),
            templateId = "hair-salon",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What haircut and color services do you offer?", "Do new clients need a patch test before coloring?", "Can I book an appointment tomorrow afternoon?", "What is your deposit and cancellation policy?")
        ),
        IndustryPresetModel(
            id = "makeup-studio",
            categoryId = "beauty-personal-care",
            label = "Makeup Studio",
            alternativeNames = listOf("Makeup Artist Studio", "MUA Studio"),
            aliases = listOf("bridal makeup", "mua", "editorial makeup", "party makeup", "makeup artist"),
            legacyIds = emptyList(),
            templateId = "hair-salon",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What haircut and color services do you offer?", "Do new clients need a patch test before coloring?", "Can I book an appointment tomorrow afternoon?", "What is your deposit and cancellation policy?")
        ),
        IndustryPresetModel(
            id = "tattoo-piercing-studio",
            categoryId = "beauty-personal-care",
            label = "Tattoo & Piercing Studio",
            alternativeNames = listOf("Tattoo Parlour", "Body Piercing Studio"),
            aliases = listOf("tattoo artist", "piercing", "flash tattoo", "custom ink", "aftercare"),
            legacyIds = emptyList(),
            templateId = "beauty-personal-care",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What beauty services and packages do you offer?", "How do I book an appointment this week?", "What is your cancellation policy?", "Do I need any preparation before my visit?")
        ),
        IndustryPresetModel(
            id = "med-spa",
            categoryId = "beauty-personal-care",
            label = "Med Spa",
            alternativeNames = listOf("Medical Spa", "Med Spas & Aesthetics"),
            aliases = listOf("medspa", "botox", "dermal fillers", "laser hair removal", "hydrafacial", "microneedling", "aesthetics"),
            legacyIds = listOf("med-spa", "Med Spas & Aesthetics"),
            templateId = "med-spa",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("How do I book an aesthetic consultation?", "What pre-treatment prep or downtime applies?", "Do you offer laser or facial packages?", "Are consultation fees credited toward treatments?")
        ),
        IndustryPresetModel(
            id = "aesthetic-centre",
            categoryId = "beauty-personal-care",
            label = "Aesthetic Centre",
            alternativeNames = listOf("Aesthetics Clinic", "Skin & Laser Centre"),
            aliases = listOf("skin clinic", "cosmetic clinic", "anti-aging", "laser clinic", "aesthetic center"),
            legacyIds = emptyList(),
            templateId = "med-spa",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("How can I book a skin or aesthetic consultation?", "What pre-treatment prep or downtime applies?", "Are consultation fees credited toward treatments?", "What is your cancellation policy?")
        ),
        IndustryPresetModel(
            id = "hospital",
            categoryId = "healthcare-medical",
            label = "Hospital",
            alternativeNames = listOf("Multi-Specialty Hospital", "Medical Center"),
            aliases = listOf("opd", "ipd", "emergency room", "hospital departments", "specialist appointment"),
            legacyIds = emptyList(),
            templateId = "healthcare-medical",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Are you accepting new patients this week?", "What should I bring to my first consultation?", "Which insurance plans are accepted?", "How do I reschedule an upcoming appointment?")
        ),
        IndustryPresetModel(
            id = "medical-clinic",
            categoryId = "healthcare-medical",
            label = "Medical Clinic",
            alternativeNames = listOf("General Practice Clinic", "Family Doctor", "Healthcare Clinic"),
            aliases = listOf("doctor", "gp", "physician", "clinic", "primary care", "outpatient", "healthcare"),
            legacyIds = listOf("Clinic", "Medical Clinic / Dental", "Medical & Dental", "Medical & Dental Clinics", "Healthcare & Wellness"),
            templateId = "healthcare-medical",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Are you accepting new patients this week?", "What should I bring to my first consultation?", "Which insurance plans are accepted?", "How do I reschedule an upcoming appointment?")
        ),
        IndustryPresetModel(
            id = "dental-clinic",
            categoryId = "healthcare-medical",
            label = "Dental Clinic",
            alternativeNames = listOf("Dentist", "Dentists & Orthodontists", "Dental Practice"),
            aliases = listOf("dentist", "orthodontist", "teeth cleaning", "root canal", "implants", "dental care", "braces", "invisalign"),
            legacyIds = listOf("dentist", "dental-clinics", "Dental & Medical Clinics", "Dental & Aesthetic Clinics", "Dentists & Orthodontists"),
            templateId = "dental-clinic",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Are you accepting new dental patients?", "How can I book a teeth cleaning or checkup?", "Do you handle urgent toothache appointments?", "Which dental insurance plans do you accept?")
        ),
        IndustryPresetModel(
            id = "eye-clinic",
            categoryId = "healthcare-medical",
            label = "Eye Clinic",
            alternativeNames = listOf("Ophthalmology Clinic", "Optometry Practice"),
            aliases = listOf("optometrist", "ophthalmologist", "eye exam", "lasik", "glasses", "contact lenses", "vision care"),
            legacyIds = emptyList(),
            templateId = "healthcare-medical",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Are you accepting new patients this week?", "What should I bring to my first consultation?", "Which insurance plans are accepted?", "How do I reschedule an upcoming appointment?")
        ),
        IndustryPresetModel(
            id = "physiotherapy-centre",
            categoryId = "healthcare-medical",
            label = "Physiotherapy Centre",
            alternativeNames = listOf("Physical Therapy Clinic", "Rehab Centre"),
            aliases = listOf("physio", "physical therapy", "sports rehab", "chiropractor", "rehabilitation", "physiotherapist"),
            legacyIds = emptyList(),
            templateId = "healthcare-medical",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Are you accepting new patients this week?", "What should I bring to my first consultation?", "Which insurance plans are accepted?", "How do I reschedule an upcoming appointment?")
        ),
        IndustryPresetModel(
            id = "diagnostic-laboratory",
            categoryId = "healthcare-medical",
            label = "Diagnostic Laboratory",
            alternativeNames = listOf("Pathology Lab", "Diagnostic Imaging Centre"),
            aliases = listOf("blood test", "lab test", "mri", "ct scan", "x-ray", "ultrasound", "home sample collection", "pathology"),
            legacyIds = emptyList(),
            templateId = "healthcare-medical",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Are you accepting new patients this week?", "What should I bring to my first consultation?", "Which insurance plans are accepted?", "How do I reschedule an upcoming appointment?")
        ),
        IndustryPresetModel(
            id = "pharmacy",
            categoryId = "healthcare-medical",
            label = "Pharmacy",
            alternativeNames = listOf("Chemist", "Medical Store", "Dispensary"),
            aliases = listOf("chemist", "medicine", "prescription refill", "drugstore", "otc", "pharmacist"),
            legacyIds = emptyList(),
            templateId = "healthcare-medical",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Are you accepting new patients this week?", "What should I bring to my first consultation?", "Which insurance plans are accepted?", "How do I reschedule an upcoming appointment?")
        ),
        IndustryPresetModel(
            id = "veterinary-clinic",
            categoryId = "healthcare-medical",
            label = "Veterinary Clinic",
            alternativeNames = listOf("Vet Clinic", "Animal Hospital", "Pet Clinic"),
            aliases = listOf("vet", "veterinarian", "pet doctor", "animal clinic", "pet vaccination", "pet care"),
            legacyIds = emptyList(),
            templateId = "healthcare-medical",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Are you accepting new patients this week?", "What should I bring to my first consultation?", "Which insurance plans are accepted?", "How do I reschedule an upcoming appointment?")
        ),
        IndustryPresetModel(
            id = "mental-health-practice",
            categoryId = "healthcare-medical",
            label = "Mental Health Practice",
            alternativeNames = listOf("Psychology & Counselling Clinic", "Psychiatry Practice"),
            aliases = listOf("therapist", "psychologist", "psychiatrist", "counselor", "counselling", "teletherapy"),
            legacyIds = emptyList(),
            templateId = "healthcare-medical",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Are you accepting new patients this week?", "What should I bring to my first consultation?", "Which insurance plans are accepted?", "How do I reschedule an upcoming appointment?")
        ),
        IndustryPresetModel(
            id = "home-healthcare",
            categoryId = "healthcare-medical",
            label = "Home Healthcare",
            alternativeNames = listOf("Home Nursing & Elder Care", "In-Home Medical Care"),
            aliases = listOf("home nurse", "elder care", "caregiver", "home health aide", "post-op home care"),
            legacyIds = emptyList(),
            templateId = "healthcare-medical",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Are you accepting new patients this week?", "What should I bring to my first consultation?", "Which insurance plans are accepted?", "How do I reschedule an upcoming appointment?")
        ),
        IndustryPresetModel(
            id = "gym",
            categoryId = "fitness-wellness",
            label = "Gym",
            alternativeNames = listOf("Health Club", "Strength & Conditioning Gym"),
            aliases = listOf("gym membership", "weights", "cardio", "crossfit", "day pass", "gyms"),
            legacyIds = listOf("gyms-fitness", "Gyms & Fitness Studios", "Gyms & Boutique Fitness"),
            templateId = "fitness-gym",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("How do I book a free trial class or gym tour?", "What membership plans and opening hours do you have?", "Do you offer personal training or group classes?", "What is your membership freeze or cancellation policy?")
        ),
        IndustryPresetModel(
            id = "fitness-studio",
            categoryId = "fitness-wellness",
            label = "Fitness Studio",
            alternativeNames = listOf("Boutique Fitness Studio", "Group Training Studio"),
            aliases = listOf("hiit", "cycling", "spin studio", "barre", "bootcamp", "group classes"),
            legacyIds = emptyList(),
            templateId = "fitness-gym",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Do you offer a free trial class or day pass?", "What are your membership tiers and hours?", "How do personal training consultations work?", "What is your membership freeze or cancellation policy?")
        ),
        IndustryPresetModel(
            id = "yoga-studio",
            categoryId = "fitness-wellness",
            label = "Yoga Studio",
            alternativeNames = listOf("Yoga Shala", "Meditation & Yoga Studio"),
            aliases = listOf("vinyasa", "hatha", "ashtanga", "yoga classes", "teacher training", "mindfulness"),
            legacyIds = emptyList(),
            templateId = "fitness-gym",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Do you offer a free trial class or day pass?", "What are your membership tiers and hours?", "How do personal training consultations work?", "What is your membership freeze or cancellation policy?")
        ),
        IndustryPresetModel(
            id = "pilates-studio",
            categoryId = "fitness-wellness",
            label = "Pilates Studio",
            alternativeNames = listOf("Reformer Pilates Studio"),
            aliases = listOf("reformer pilates", "mat pilates", "core studio"),
            legacyIds = emptyList(),
            templateId = "fitness-gym",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Do you offer a free trial class or day pass?", "What are your membership tiers and hours?", "How do personal training consultations work?", "What is your membership freeze or cancellation policy?")
        ),
        IndustryPresetModel(
            id = "personal-training",
            categoryId = "fitness-wellness",
            label = "Personal Training",
            alternativeNames = listOf("Personal Trainers & Coaches", "1-on-1 Fitness Coaching"),
            aliases = listOf("personal trainer", "pt", "fitness coach", "online fitness coaching", "strength coach"),
            legacyIds = listOf("personal-trainer", "Personal Trainers & Coaches"),
            templateId = "fitness-gym",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Do you offer a free trial class or day pass?", "What are your membership tiers and hours?", "How do personal training consultations work?", "What is your membership freeze or cancellation policy?")
        ),
        IndustryPresetModel(
            id = "spa",
            categoryId = "fitness-wellness",
            label = "Spa",
            alternativeNames = listOf("Day Spa", "Wellness Sanctuary"),
            aliases = listOf("day spa", "sauna", "hammam", "body scrub", "spa gift voucher", "couples spa"),
            legacyIds = listOf("Spa", "Wellness & Spas", "Day Spas & Wellness Centers", "Spa & Wellness Centers", "Spas & Wellness Sanctuaries"),
            templateId = "fitness-wellness",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Do you offer a trial pass or intro consultation?", "What memberships and class packs do you offer?", "What should I bring for my first visit?", "What are your opening hours?")
        ),
        IndustryPresetModel(
            id = "massage-therapy",
            categoryId = "fitness-wellness",
            label = "Massage Therapy",
            alternativeNames = listOf("Massage Clinic", "Bodywork Practice"),
            aliases = listOf("deep tissue", "swedish massage", "sports massage", "therapeutic massage", "reflexology"),
            legacyIds = listOf("Wellness Spa & Massage"),
            templateId = "fitness-wellness",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Do you offer a trial pass or intro consultation?", "What memberships and class packs do you offer?", "What should I bring for my first visit?", "What are your opening hours?")
        ),
        IndustryPresetModel(
            id = "nutrition-dietetics",
            categoryId = "fitness-wellness",
            label = "Nutrition & Dietetics",
            alternativeNames = listOf("Dietitian Practice", "Nutritionist"),
            aliases = listOf("dietitian", "nutritionist", "meal plan", "weight management", "sports nutrition"),
            legacyIds = emptyList(),
            templateId = "fitness-wellness",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Do you offer a trial pass or intro consultation?", "What memberships and class packs do you offer?", "What should I bring for my first visit?", "What are your opening hours?")
        ),
        IndustryPresetModel(
            id = "wellness-centre",
            categoryId = "fitness-wellness",
            label = "Wellness Centre",
            alternativeNames = listOf("Wellness & Therapy Practices", "Holistic Health Centre"),
            aliases = listOf("wellness center", "acupuncture", "cryotherapy", "holistic", "wellness therapy"),
            legacyIds = listOf("wellness-therapy", "Wellness & Therapy Practices", "Wellness Studio", "Wellness"),
            templateId = "fitness-wellness",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Do you offer a trial pass or intro consultation?", "What memberships and class packs do you offer?", "What should I bring for my first visit?", "What are your opening hours?")
        ),
        IndustryPresetModel(
            id = "car-dealership",
            categoryId = "automotive",
            label = "Car Dealership",
            alternativeNames = listOf("Auto Dealer", "Automobile Showroom"),
            aliases = listOf("cars", "used cars", "new cars", "test drive", "trade in", "auto sales", "automobile", "showroom"),
            legacyIds = emptyList(),
            templateId = "automotive",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What details do you need from me for a quote?", "How do I book an appointment for my vehicle?", "What are your workshop operating hours?", "Do you offer warranties on your work?")
        ),
        IndustryPresetModel(
            id = "motorcycle-dealership",
            categoryId = "automotive",
            label = "Motorcycle Dealership",
            alternativeNames = listOf("Bike Showroom", "Powersports Dealer"),
            aliases = listOf("motorcycles", "bikes", "scooters", "two wheeler", "test ride", "automobile"),
            legacyIds = emptyList(),
            templateId = "automotive",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What details do you need from me for a quote?", "How do I book an appointment for my vehicle?", "What are your workshop operating hours?", "Do you offer warranties on your work?")
        ),
        IndustryPresetModel(
            id = "car-detailing",
            categoryId = "automotive",
            label = "Car Detailing",
            alternativeNames = listOf("Auto Detailing Studio", "Ceramic & PPF Studio"),
            aliases = listOf("ceramic coating", "ppf", "paint protection film", "paint correction", "interior detailing", "auto spa", "automobile"),
            legacyIds = emptyList(),
            templateId = "car-detailing",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What is ceramic coating?", "How can I book a detailing appointment?", "What information do you need to provide a quotation?", "Do you offer paint correction?", "How much does interior detailing cost?")
        ),
        IndustryPresetModel(
            id = "car-wash",
            categoryId = "automotive",
            label = "Car Wash",
            alternativeNames = listOf("Express Wash & Valeting", "Auto Wash Centre"),
            aliases = listOf("car wash", "valeting", "express wash", "foam wash", "underbody wash", "automobile"),
            legacyIds = emptyList(),
            templateId = "car-detailing",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What is ceramic coating?", "How can I book a detailing appointment?", "What information do you need to provide a quotation?", "Do you offer paint correction?", "How much does interior detailing cost?")
        ),
        IndustryPresetModel(
            id = "automotive-repair",
            categoryId = "automotive",
            label = "Automotive Repair",
            alternativeNames = listOf("Auto Garage", "Car Service Workshop", "Mechanic Shop"),
            aliases = listOf("garage", "auto repair", "mechanic", "car service", "workshop", "brake repair", "oil change", "mot", "inspection", "automobile"),
            legacyIds = emptyList(),
            templateId = "automotive-repair",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("How do I book my vehicle for inspection or servicing?", "What details do you need for a repair estimate?", "Do you handle brake, AC, or engine diagnostics?", "What are your workshop drop-off hours?")
        ),
        IndustryPresetModel(
            id = "tyre-accessories-shop",
            categoryId = "automotive",
            label = "Tyre & Accessories Shop",
            alternativeNames = listOf("Tire & Wheel Centre", "Auto Accessories Store"),
            aliases = listOf("tyres", "tires", "wheel alignment", "balancing", "alloys", "car audio", "accessories", "automobile", "garage"),
            legacyIds = emptyList(),
            templateId = "automotive-repair",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What details do you need for a repair or service quote?", "How do I book my car in for diagnostics or servicing?", "What are your workshop hours and drop-off rules?", "Do you offer a warranty on parts and labour?")
        ),
        IndustryPresetModel(
            id = "car-rental",
            categoryId = "automotive",
            label = "Car Rental",
            alternativeNames = listOf("Vehicle Hire", "Fleet Rental Agency"),
            aliases = listOf("rent a car", "car hire", "self drive", "airport pickup", "chauffeur", "automobile"),
            legacyIds = emptyList(),
            templateId = "automotive",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What details do you need from me for a quote?", "How do I book an appointment for my vehicle?", "What are your workshop operating hours?", "Do you offer warranties on your work?")
        ),
        IndustryPresetModel(
            id = "driving-school",
            categoryId = "automotive",
            label = "Driving School",
            alternativeNames = listOf("Driver Training Academy"),
            aliases = listOf("driving lessons", "learner licence", "road test", "manual", "automatic lessons"),
            legacyIds = emptyList(),
            templateId = "education-training",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which courses or programs do you offer?", "When do upcoming batches start?", "How can I book a demo session or counselling call?", "What are your fees and refund policies?")
        ),
        IndustryPresetModel(
            id = "ev-services",
            categoryId = "automotive",
            label = "EV Services",
            alternativeNames = listOf("Electric Vehicle Service & Charging", "EV Care Centre"),
            aliases = listOf("electric vehicle", "ev charger", "ev repair", "battery diagnostics", "tesla service", "automobile"),
            legacyIds = emptyList(),
            templateId = "automotive-repair",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What details do you need for a repair or service quote?", "How do I book my car in for diagnostics or servicing?", "What are your workshop hours and drop-off rules?", "Do you offer a warranty on parts and labour?")
        ),
        IndustryPresetModel(
            id = "school",
            categoryId = "education-training",
            label = "School",
            alternativeNames = listOf("K-12 School", "Academy"),
            aliases = listOf("admissions", "k12", "primary school", "high school", "school tour", "curriculum"),
            legacyIds = listOf("education", "Educational Institutions & Tutors"),
            templateId = "education-training",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which courses or programs do you offer?", "When do upcoming batches start?", "How can I book a demo session or counselling call?", "What are your fees and refund policies?")
        ),
        IndustryPresetModel(
            id = "college-university",
            categoryId = "education-training",
            label = "College & University",
            alternativeNames = listOf("Higher Education Institution", "Campus Admissions"),
            aliases = listOf("degree", "bachelors", "masters", "mba", "university", "college admissions", "prospectus"),
            legacyIds = emptyList(),
            templateId = "education-training",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which courses or programs do you offer?", "When do upcoming batches start?", "How can I book a demo session or counselling call?", "What are your fees and refund policies?")
        ),
        IndustryPresetModel(
            id = "coaching-institute",
            categoryId = "education-training",
            label = "Coaching Institute",
            alternativeNames = listOf("Test Prep & Coaching Centre"),
            aliases = listOf("jee", "neet", "sat", "ielts", "gre", "upsc", "competitive exams", "batches", "coaching", "tuition"),
            legacyIds = emptyList(),
            templateId = "coaching-institute",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which courses and upcoming batch schedules do you offer?", "What are the fees and installment options?", "How can a student book a demo class or counselling call?", "Do you provide online and classroom options?")
        ),
        IndustryPresetModel(
            id = "tuition-centre",
            categoryId = "education-training",
            label = "Tuition Centre",
            alternativeNames = listOf("Tutoring Centre", "Private Tutors"),
            aliases = listOf("tuition", "tutor", "private tutor", "homework help", "math tutor", "science tuition", "classes"),
            legacyIds = emptyList(),
            templateId = "coaching-institute",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which courses and upcoming batches do you offer?", "What are the fees and installment options?", "How can a student book a demo class or counselling session?", "What study materials or test series are included?")
        ),
        IndustryPresetModel(
            id = "vocational-training",
            categoryId = "education-training",
            label = "Vocational Training",
            alternativeNames = listOf("Skill Development & Trade Institute"),
            aliases = listOf("certification", "bootcamp", "trade school", "upskilling", "diploma"),
            legacyIds = emptyList(),
            templateId = "education-training",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which courses or programs do you offer?", "When do upcoming batches start?", "How can I book a demo session or counselling call?", "What are your fees and refund policies?")
        ),
        IndustryPresetModel(
            id = "online-education",
            categoryId = "education-training",
            label = "Online Education",
            alternativeNames = listOf("EdTech Platform", "Cohort & Course Provider"),
            aliases = listOf("e-learning", "cohort", "video course", "edtech", "webinar"),
            legacyIds = emptyList(),
            templateId = "education-training",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which courses or programs do you offer?", "When do upcoming batches start?", "How can I book a demo session or counselling call?", "What are your fees and refund policies?")
        ),
        IndustryPresetModel(
            id = "language-school",
            categoryId = "education-training",
            label = "Language School",
            alternativeNames = listOf("Language Institute"),
            aliases = listOf("english", "german", "spanish", "french", "ielts", "toefl", "cefr", "spoken english", "tuition"),
            legacyIds = emptyList(),
            templateId = "coaching-institute",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which courses and upcoming batches do you offer?", "What are the fees and installment options?", "How can a student book a demo class or counselling session?", "What study materials or test series are included?")
        ),
        IndustryPresetModel(
            id = "music-dance-academy",
            categoryId = "education-training",
            label = "Music & Dance Academy",
            alternativeNames = listOf("Performing Arts School"),
            aliases = listOf("guitar", "piano", "vocal classes", "dance studio", "ballet", "classical music", "arts academy"),
            legacyIds = emptyList(),
            templateId = "education-training",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which courses or programs do you offer?", "When do upcoming batches start?", "How can I book a demo session or counselling call?", "What are your fees and refund policies?")
        ),
        IndustryPresetModel(
            id = "career-counselling",
            categoryId = "education-training",
            label = "Career Counselling",
            alternativeNames = listOf("Study Abroad & Career Advisory"),
            aliases = listOf("study abroad", "career coach", "college counselor", "overseas education"),
            legacyIds = emptyList(),
            templateId = "education-training",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which courses or programs do you offer?", "When do upcoming batches start?", "How can I book a demo session or counselling call?", "What are your fees and refund policies?")
        ),
        IndustryPresetModel(
            id = "restaurant",
            categoryId = "food-beverage",
            label = "Restaurant",
            alternativeNames = listOf("Fine Dining & Casual Restaurant", "Eatery"),
            aliases = listOf("dining", "table booking", "reservation", "menu", "allergens", "halal", "vegan", "takeaway"),
            legacyIds = listOf("restaurants", "Restaurants & Dining", "Restaurants & Hospitality"),
            templateId = "restaurant",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Can I book a table for four tonight?", "Do you have vegan or gluten-free menu options?", "What are your kitchen opening and last-order hours?", "Do you offer takeaway or local delivery?")
        ),
        IndustryPresetModel(
            id = "cafe",
            categoryId = "food-beverage",
            label = "Café",
            alternativeNames = listOf("Coffee Shop", "Bistro & Roastery"),
            aliases = listOf("coffee", "espresso", "brunch", "cafe", "pastries", "wifi"),
            legacyIds = emptyList(),
            templateId = "restaurant",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Do you have any vegan or gluten-free dishes?", "Can I book a table for 4 people this Friday at 7 PM?", "What are your opening and last-order hours?", "Do you offer takeaway or delivery?")
        ),
        IndustryPresetModel(
            id = "bakery",
            categoryId = "food-beverage",
            label = "Bakery",
            alternativeNames = listOf("Patisserie & Cake Studio"),
            aliases = listOf("custom cake", "wedding cake", "pastry", "bread", "cupcakes"),
            legacyIds = emptyList(),
            templateId = "restaurant",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Do you have any vegan or gluten-free dishes?", "Can I book a table for 4 people this Friday at 7 PM?", "What are your opening and last-order hours?", "Do you offer takeaway or delivery?")
        ),
        IndustryPresetModel(
            id = "cloud-kitchen",
            categoryId = "food-beverage",
            label = "Cloud Kitchen",
            alternativeNames = listOf("Ghost Kitchen", "Delivery-Only Kitchen"),
            aliases = listOf("virtual kitchen", "delivery kitchen", "meal prep"),
            legacyIds = emptyList(),
            templateId = "restaurant",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Do you have any vegan or gluten-free dishes?", "Can I book a table for 4 people this Friday at 7 PM?", "What are your opening and last-order hours?", "Do you offer takeaway or delivery?")
        ),
        IndustryPresetModel(
            id = "fast-food-outlet",
            categoryId = "food-beverage",
            label = "Fast Food Outlet",
            alternativeNames = listOf("Quick Service Restaurant (QSR)"),
            aliases = listOf("qsr", "burgers", "pizza", "takeout", "combo meals"),
            legacyIds = emptyList(),
            templateId = "restaurant",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Do you have any vegan or gluten-free dishes?", "Can I book a table for 4 people this Friday at 7 PM?", "What are your opening and last-order hours?", "Do you offer takeaway or delivery?")
        ),
        IndustryPresetModel(
            id = "catering",
            categoryId = "food-beverage",
            label = "Catering",
            alternativeNames = listOf("Event & Corporate Catering"),
            aliases = listOf("buffet", "wedding catering", "corporate lunch", "private chef"),
            legacyIds = emptyList(),
            templateId = "restaurant",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Do you have any vegan or gluten-free dishes?", "Can I book a table for 4 people this Friday at 7 PM?", "What are your opening and last-order hours?", "Do you offer takeaway or delivery?")
        ),
        IndustryPresetModel(
            id = "food-truck",
            categoryId = "food-beverage",
            label = "Food Truck",
            alternativeNames = listOf("Mobile Kitchen & Street Food"),
            aliases = listOf("street food", "event truck", "pop-up food"),
            legacyIds = emptyList(),
            templateId = "restaurant",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Do you have any vegan or gluten-free dishes?", "Can I book a table for 4 people this Friday at 7 PM?", "What are your opening and last-order hours?", "Do you offer takeaway or delivery?")
        ),
        IndustryPresetModel(
            id = "sweet-shop",
            categoryId = "food-beverage",
            label = "Sweet Shop",
            alternativeNames = listOf("Confectionery & Mithai Store", "Dessert Shop"),
            aliases = listOf("mithai", "sweets", "desserts", "gelato", "chocolate", "festival hampers"),
            legacyIds = emptyList(),
            templateId = "restaurant",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Do you have any vegan or gluten-free dishes?", "Can I book a table for 4 people this Friday at 7 PM?", "What are your opening and last-order hours?", "Do you offer takeaway or delivery?")
        ),
        IndustryPresetModel(
            id = "food-delivery-business",
            categoryId = "food-beverage",
            label = "Food Delivery Business",
            alternativeNames = listOf("Tiffin & Meal Subscription Service"),
            aliases = listOf("meal delivery", "tiffin", "meal box", "subscription meals"),
            legacyIds = emptyList(),
            templateId = "restaurant",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Do you have any vegan or gluten-free dishes?", "Can I book a table for 4 people this Friday at 7 PM?", "What are your opening and last-order hours?", "Do you offer takeaway or delivery?")
        ),
        IndustryPresetModel(
            id = "retail-store",
            categoryId = "retail-ecommerce",
            label = "Retail Store",
            alternativeNames = listOf("Brick-and-Mortar Shop", "Boutique Store"),
            aliases = listOf("shop", "store", "in-store pickup", "retail"),
            legacyIds = listOf("Retail", "Retail & Booking Services"),
            templateId = "ecommerce-store",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What is your shipping speed and cost?", "How do I return or exchange an item?", "How can I check the status of my order?", "Which products do you currently offer?")
        ),
        IndustryPresetModel(
            id = "online-store",
            categoryId = "retail-ecommerce",
            label = "Online Store",
            alternativeNames = listOf("E-commerce Storefront", "D2C Brand"),
            aliases = listOf("ecommerce", "e-commerce", "shopify", "woocommerce", "d2c", "online shopping", "order tracking"),
            legacyIds = listOf("E-commerce"),
            templateId = "ecommerce-store",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("How do I track my existing order?", "What is your return and refund policy?", "How long does standard shipping take?", "Are all listed items currently in stock?")
        ),
        IndustryPresetModel(
            id = "supermarket",
            categoryId = "retail-ecommerce",
            label = "Supermarket",
            alternativeNames = listOf("Hypermarket & Department Store"),
            aliases = listOf("hypermarket", "department store", "daily essentials"),
            legacyIds = emptyList(),
            templateId = "ecommerce-store",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What is your shipping speed and cost?", "How do I return or exchange an item?", "How can I check the status of my order?", "Which products do you currently offer?")
        ),
        IndustryPresetModel(
            id = "fashion-apparel",
            categoryId = "retail-ecommerce",
            label = "Fashion & Apparel",
            alternativeNames = listOf("Clothing Brand & Boutique"),
            aliases = listOf("clothing", "apparel", "boutique", "footwear", "menswear", "womenswear", "sizing"),
            legacyIds = emptyList(),
            templateId = "ecommerce-store",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What is your shipping speed and cost?", "How do I return or exchange an item?", "How can I check the status of my order?", "Which products do you currently offer?")
        ),
        IndustryPresetModel(
            id = "electronics-store",
            categoryId = "retail-ecommerce",
            label = "Electronics Store",
            alternativeNames = listOf("Consumer Tech & Gadget Retailer"),
            aliases = listOf("appliances", "laptops", "smartphones", "gadgets", "warranty"),
            legacyIds = emptyList(),
            templateId = "ecommerce-store",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What is your shipping speed and cost?", "How do I return or exchange an item?", "How can I check the status of my order?", "Which products do you currently offer?")
        ),
        IndustryPresetModel(
            id = "jewellery-store",
            categoryId = "retail-ecommerce",
            label = "Jewellery Store",
            alternativeNames = listOf("Jewelry Boutique & Goldsmith"),
            aliases = listOf("jewelry", "jewellery", "gold", "diamond", "custom rings", "bridal jewellery"),
            legacyIds = emptyList(),
            templateId = "ecommerce-store",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What is your shipping speed and cost?", "How do I return or exchange an item?", "How can I check the status of my order?", "Which products do you currently offer?")
        ),
        IndustryPresetModel(
            id = "furniture-store",
            categoryId = "retail-ecommerce",
            label = "Furniture Store",
            alternativeNames = listOf("Home Furnishings & Decor Showroom"),
            aliases = listOf("sofa", "home decor", "custom furniture", "showroom", "delivery assembly"),
            legacyIds = emptyList(),
            templateId = "ecommerce-store",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What is your shipping speed and cost?", "How do I return or exchange an item?", "How can I check the status of my order?", "Which products do you currently offer?")
        ),
        IndustryPresetModel(
            id = "grocery-store",
            categoryId = "retail-ecommerce",
            label = "Grocery Store",
            alternativeNames = listOf("Kirana & Fresh Produce Market"),
            aliases = listOf("groceries", "kirana", "organic market", "fresh produce"),
            legacyIds = emptyList(),
            templateId = "ecommerce-store",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What is your shipping speed and cost?", "How do I return or exchange an item?", "How can I check the status of my order?", "Which products do you currently offer?")
        ),
        IndustryPresetModel(
            id = "wholesale-business",
            categoryId = "retail-ecommerce",
            label = "Wholesale Business",
            alternativeNames = listOf("B2B Distributor & Wholesaler"),
            aliases = listOf("b2b supply", "bulk orders", "moq", "distributor", "trade account"),
            legacyIds = emptyList(),
            templateId = "ecommerce-store",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What is your shipping speed and cost?", "How do I return or exchange an item?", "How can I check the status of my order?", "Which products do you currently offer?")
        ),
        IndustryPresetModel(
            id = "marketplace",
            categoryId = "retail-ecommerce",
            label = "Marketplace",
            alternativeNames = listOf("Multi-Vendor Platform"),
            aliases = listOf("multi vendor", "platform", "buyers and sellers", "marketplace"),
            legacyIds = emptyList(),
            templateId = "ecommerce-store",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What is your shipping speed and cost?", "How do I return or exchange an item?", "How can I check the status of my order?", "Which products do you currently offer?")
        ),
        IndustryPresetModel(
            id = "real-estate-agency",
            categoryId = "real-estate-property",
            label = "Real Estate Agency",
            alternativeNames = listOf("Property Brokerage & Realtors"),
            aliases = listOf("realtor", "real estate", "homes for sale", "apartments", "viewing", "broker", "property"),
            legacyIds = listOf("real-estate", "Real Estate", "Real Estate Agencies"),
            templateId = "real-estate-agency",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("How do I schedule a property viewing?", "Which neighbourhoods or property types do you cover?", "What details do you need to match me with rentals or homes for sale?", "How can I request a property valuation?")
        ),
        IndustryPresetModel(
            id = "property-management",
            categoryId = "real-estate-property",
            label = "Property Management",
            alternativeNames = listOf("Lettings & HOA Management"),
            aliases = listOf("tenant support", "maintenance request", "landlord", "rent collection", "lettings"),
            legacyIds = emptyList(),
            templateId = "real-estate-agency",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which neighbourhoods and property types do you cover?", "How can I book a property viewing?", "What details do you need to match me with rentals or homes?", "Do you offer landlord property management or valuations?")
        ),
        IndustryPresetModel(
            id = "property-development",
            categoryId = "real-estate-property",
            label = "Property Development",
            alternativeNames = listOf("Real Estate Developer & Builder"),
            aliases = listOf("new builds", "pre-launch", "floor plans", "site visit", "developer"),
            legacyIds = emptyList(),
            templateId = "real-estate-agency",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which neighbourhoods and property types do you cover?", "How can I book a property viewing?", "What details do you need to match me with rentals or homes?", "Do you offer landlord property management or valuations?")
        ),
        IndustryPresetModel(
            id = "construction-company",
            categoryId = "real-estate-property",
            label = "Construction Company",
            alternativeNames = listOf("General Contractor & Civil Builder"),
            aliases = listOf("contractor", "builder", "civil engineering", "commercial build", "turnkey"),
            legacyIds = emptyList(),
            templateId = "real-estate-property",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which locations and property types do you cover?", "How can I schedule a property viewing or consultation?", "What details do you need to match me with listings?", "Do you also handle property management or valuations?")
        ),
        IndustryPresetModel(
            id = "commercial-real-estate",
            categoryId = "real-estate-property",
            label = "Commercial Real Estate",
            alternativeNames = listOf("CRE Brokerage & Office Leasing"),
            aliases = listOf("cre", "office space", "warehouse lease", "retail lease", "coworking"),
            legacyIds = emptyList(),
            templateId = "real-estate-agency",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which neighbourhoods and property types do you cover?", "How can I book a property viewing?", "What details do you need to match me with rentals or homes?", "Do you offer landlord property management or valuations?")
        ),
        IndustryPresetModel(
            id = "interior-design",
            categoryId = "real-estate-property",
            label = "Interior Design",
            alternativeNames = listOf("Interior Architecture & Turnkey Decor"),
            aliases = listOf("interiors", "home styling", "modular kitchen", "3d render", "design studio"),
            legacyIds = emptyList(),
            templateId = "real-estate-property",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which locations and property types do you cover?", "How can I schedule a property viewing or consultation?", "What details do you need to match me with listings?", "Do you also handle property management or valuations?")
        ),
        IndustryPresetModel(
            id = "architecture-firm",
            categoryId = "real-estate-property",
            label = "Architecture Firm",
            alternativeNames = listOf("Architectural Practice"),
            aliases = listOf("architect", "blueprints", "building permits", "structural design"),
            legacyIds = emptyList(),
            templateId = "real-estate-property",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which locations and property types do you cover?", "How can I schedule a property viewing or consultation?", "What details do you need to match me with listings?", "Do you also handle property management or valuations?")
        ),
        IndustryPresetModel(
            id = "consultancy",
            categoryId = "professional-services",
            label = "Consultancy",
            alternativeNames = listOf("Management & Business Consulting"),
            aliases = listOf("consulting", "strategy", "advisor", "consultant", "management consulting"),
            legacyIds = listOf("Consulting", "Consulting & Agency", "Professional Consulting"),
            templateId = "professional-services",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What services and practice areas do you cover?", "How do I book an initial consultation?", "What documents do I need to prepare?", "What are your office hours and consultation fees?")
        ),
        IndustryPresetModel(
            id = "law-firm",
            categoryId = "professional-services",
            label = "Law Firm",
            alternativeNames = listOf("Legal Practice & Attorneys"),
            aliases = listOf("lawyer", "attorney", "solicitor", "advocate", "legal", "notary", "litigation"),
            legacyIds = emptyList(),
            templateId = "law-firm",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which areas of law does your firm handle?", "How do I book an initial legal consultation?", "What documents should I prepare before meeting an attorney?", "What are your consultation hours?")
        ),
        IndustryPresetModel(
            id = "accounting-firm",
            categoryId = "professional-services",
            label = "Accounting Firm",
            alternativeNames = listOf("CPA, Bookkeeping & Audit Firm"),
            aliases = listOf("cpa", "accountant", "bookkeeping", "audit", "payroll", "chartered accountant", "ca"),
            legacyIds = emptyList(),
            templateId = "accounting-tax",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Do you handle both individual tax returns and business bookkeeping?", "What documents do I need for a tax consultation?", "How are your monthly accounting packages structured?", "How do I book a scoping call?")
        ),
        IndustryPresetModel(
            id = "tax-consultancy",
            categoryId = "professional-services",
            label = "Tax Consultancy",
            alternativeNames = listOf("Tax Advisory & Filing Practice"),
            aliases = listOf("tax filing", "vat", "gst", "income tax", "corporate tax", "tax advisor"),
            legacyIds = emptyList(),
            templateId = "accounting-tax",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Do you handle both individual tax returns and business bookkeeping?", "What documents do I need for a tax consultation?", "How are your monthly accounting packages structured?", "How do I book a scoping call?")
        ),
        IndustryPresetModel(
            id = "financial-advisory",
            categoryId = "professional-services",
            label = "Financial Advisory",
            alternativeNames = listOf("Wealth Management & Financial Planning"),
            aliases = listOf("wealth manager", "financial planner", "investments", "retirement planning"),
            legacyIds = emptyList(),
            templateId = "professional-services",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What services and practice areas do you cover?", "How do I book an initial consultation?", "What documents do I need to prepare?", "What are your office hours and consultation fees?")
        ),
        IndustryPresetModel(
            id = "insurance-agency",
            categoryId = "professional-services",
            label = "Insurance Agency",
            alternativeNames = listOf("Insurance Broker & Risk Advisory"),
            aliases = listOf("insurance", "life insurance", "health insurance", "auto insurance", "commercial policy", "claims"),
            legacyIds = emptyList(),
            templateId = "professional-services",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What services and practice areas do you cover?", "How do I book an initial consultation?", "What documents do I need to prepare?", "What are your office hours and consultation fees?")
        ),
        IndustryPresetModel(
            id = "recruitment-agency",
            categoryId = "professional-services",
            label = "Recruitment Agency",
            alternativeNames = listOf("Staffing & Executive Search"),
            aliases = listOf("recruiter", "headhunter", "staffing", "hr agency", "hiring", "talent acquisition"),
            legacyIds = emptyList(),
            templateId = "professional-services",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What services and practice areas do you cover?", "How do I book an initial consultation?", "What documents do I need to prepare?", "What are your office hours and consultation fees?")
        ),
        IndustryPresetModel(
            id = "business-services",
            categoryId = "professional-services",
            label = "Business Services",
            alternativeNames = listOf("Corporate & B2B Support Services"),
            aliases = listOf("b2b services", "company formation", "pro services", "translation", "virtual office"),
            legacyIds = listOf("Professional Services", "Professional & Trades"),
            templateId = "professional-services",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What services and practice areas do you cover?", "How do I book an initial consultation?", "What documents do I need to prepare?", "What are your office hours and consultation fees?")
        ),
        IndustryPresetModel(
            id = "software-company",
            categoryId = "technology-digital-services",
            label = "Software Company",
            alternativeNames = listOf("Custom Software Engineering"),
            aliases = listOf("software development", "app development", "dev shop", "enterprise software"),
            legacyIds = emptyList(),
            templateId = "saas-software",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What plans and trial options do you offer?", "How do I book a live walkthrough or demo?", "Which integrations are currently supported?", "What are your support hours and cancellation terms?")
        ),
        IndustryPresetModel(
            id = "saas-business",
            categoryId = "technology-digital-services",
            label = "SaaS Business",
            alternativeNames = listOf("Cloud Software Platform"),
            aliases = listOf("saas", "software as a service", "b2b saas", "subscription software", "trial", "demo"),
            legacyIds = emptyList(),
            templateId = "saas-software",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What plans and trial options do you offer?", "How do I book a live walkthrough or demo?", "Which integrations are currently supported?", "What are your support hours and cancellation terms?")
        ),
        IndustryPresetModel(
            id = "ai-automation-agency",
            categoryId = "technology-digital-services",
            label = "AI & Automation Agency",
            alternativeNames = listOf("AI Systems & Workflow Integrator"),
            aliases = listOf("ai agency", "automation", "n8n", "zapier", "make", "ai agents", "llm"),
            legacyIds = emptyList(),
            templateId = "digital-marketing-agency",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What marketing services do you offer?", "What details do you need to prepare a campaign proposal?", "How can I book a strategy discovery call?", "Do you require minimum retainers or ad spend?")
        ),
        IndustryPresetModel(
            id = "it-services",
            categoryId = "technology-digital-services",
            label = "IT Services",
            alternativeNames = listOf("Managed Service Provider (MSP)", "IT Support"),
            aliases = listOf("msp", "helpdesk", "network support", "cloud migration", "it support"),
            legacyIds = emptyList(),
            templateId = "saas-software",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What plans and trial options do you offer?", "How do I book a live walkthrough or demo?", "Which integrations are currently supported?", "What are your support hours and cancellation terms?")
        ),
        IndustryPresetModel(
            id = "web-development-agency",
            categoryId = "technology-digital-services",
            label = "Web Development Agency",
            alternativeNames = listOf("Website & E-commerce Studio"),
            aliases = listOf("web design", "nextjs", "wordpress", "shopify agency", "web developer"),
            legacyIds = emptyList(),
            templateId = "digital-marketing-agency",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What marketing services do you offer?", "What details do you need to prepare a campaign proposal?", "How can I book a strategy discovery call?", "Do you require minimum retainers or ad spend?")
        ),
        IndustryPresetModel(
            id = "digital-marketing-agency",
            categoryId = "technology-digital-services",
            label = "Digital Marketing Agency",
            alternativeNames = listOf("Performance Marketing & Growth Agency"),
            aliases = listOf("digital agency", "seo", "ppc", "google ads", "meta ads", "social media marketing", "marketing agency", "agency"),
            legacyIds = listOf("Digital Agency"),
            templateId = "digital-marketing-agency",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which digital marketing channels do you manage?", "What budget or project details do you need for a proposal?", "How do I book a strategy discovery call?", "What does your client onboarding process look like?")
        ),
        IndustryPresetModel(
            id = "creative-agency",
            categoryId = "technology-digital-services",
            label = "Creative Agency",
            alternativeNames = listOf("Branding & Design Studio"),
            aliases = listOf("branding", "ui ux", "graphic design", "motion studio", "brand identity"),
            legacyIds = emptyList(),
            templateId = "digital-marketing-agency",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What marketing services do you offer?", "What details do you need to prepare a campaign proposal?", "How can I book a strategy discovery call?", "Do you require minimum retainers or ad spend?")
        ),
        IndustryPresetModel(
            id = "cybersecurity-services",
            categoryId = "technology-digital-services",
            label = "Cybersecurity Services",
            alternativeNames = listOf("Security Audit & SOC Provider"),
            aliases = listOf("pentest", "soc", "vapt", "infosec", "iso 27001", "soc2", "security audit"),
            legacyIds = emptyList(),
            templateId = "saas-software",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What plans and trial options do you offer?", "How do I book a live walkthrough or demo?", "Which integrations are currently supported?", "What are your support hours and cancellation terms?")
        ),
        IndustryPresetModel(
            id = "computer-repair",
            categoryId = "technology-digital-services",
            label = "Computer Repair",
            alternativeNames = listOf("Laptop, PC & Device Repair Shop"),
            aliases = listOf("laptop repair", "phone repair", "screen replacement", "data recovery", "pc fix"),
            legacyIds = emptyList(),
            templateId = "technology-digital-services",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What services or plans do you provide?", "How do I book a product demo or discovery call?", "What details do you need to prepare a proposal?", "What are your support hours and onboarding timelines?")
        ),
        IndustryPresetModel(
            id = "hotel",
            categoryId = "hospitality-tourism",
            label = "Hotel",
            alternativeNames = listOf("Boutique & Business Hotel"),
            aliases = listOf("rooms", "check in", "check out", "concierge", "room booking", "accommodation"),
            legacyIds = listOf("hospitality", "Hospitality", "Hotels & Hospitality"),
            templateId = "hotel-hospitality",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What are your check-in and check-out times?", "Do you have airport transfers or on-site parking?", "What room types and amenities are included?", "What is your booking cancellation policy?")
        ),
        IndustryPresetModel(
            id = "resort",
            categoryId = "hospitality-tourism",
            label = "Resort",
            alternativeNames = listOf("Luxury & Holiday Resort"),
            aliases = listOf("all inclusive", "villas", "spa resort", "beach resort", "retreat"),
            legacyIds = emptyList(),
            templateId = "hotel-hospitality",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What are your check-in and check-out times?", "Do you offer parking, breakfast, or airport transfers?", "Are pets allowed at your property?", "What is your booking cancellation policy?")
        ),
        IndustryPresetModel(
            id = "guest-house",
            categoryId = "hospitality-tourism",
            label = "Guest House",
            alternativeNames = listOf("Bed & Breakfast / B&B"),
            aliases = listOf("bnb", "bed and breakfast", "homestay", "guesthouse"),
            legacyIds = emptyList(),
            templateId = "hotel-hospitality",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What are your check-in and check-out times?", "Do you offer parking, breakfast, or airport transfers?", "Are pets allowed at your property?", "What is your booking cancellation policy?")
        ),
        IndustryPresetModel(
            id = "hostel",
            categoryId = "hospitality-tourism",
            label = "Hostel",
            alternativeNames = listOf("Backpacker & Co-Living Hostel"),
            aliases = listOf("dorms", "bunk beds", "lockers", "youth hostel"),
            legacyIds = emptyList(),
            templateId = "hotel-hospitality",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What are your check-in and check-out times?", "Do you offer parking, breakfast, or airport transfers?", "Are pets allowed at your property?", "What is your booking cancellation policy?")
        ),
        IndustryPresetModel(
            id = "travel-agency",
            categoryId = "hospitality-tourism",
            label = "Travel Agency",
            alternativeNames = listOf("Travel Desk & Holiday Planner"),
            aliases = listOf("flights", "visa assistance", "holiday packages", "itinerary", "travel agent"),
            legacyIds = emptyList(),
            templateId = "hospitality-tourism",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What are your check-in and check-out times?", "What room types or tour packages do you offer?", "Do you allow pets or provide airport transfers?", "What is your cancellation policy?")
        ),
        IndustryPresetModel(
            id = "tour-operator",
            categoryId = "hospitality-tourism",
            label = "Tour Operator",
            alternativeNames = listOf("Guided Excursions & Adventure Tours"),
            aliases = listOf("day tours", "excursions", "safari", "trekking", "city tour"),
            legacyIds = emptyList(),
            templateId = "hospitality-tourism",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What are your check-in and check-out times?", "What room types or tour packages do you offer?", "Do you allow pets or provide airport transfers?", "What is your cancellation policy?")
        ),
        IndustryPresetModel(
            id = "holiday-rental",
            categoryId = "hospitality-tourism",
            label = "Holiday Rental",
            alternativeNames = listOf("Vacation Home & Serviced Apartment"),
            aliases = listOf("airbnb", "vrbo", "vacation rental", "serviced apartment", "villa rental"),
            legacyIds = emptyList(),
            templateId = "hotel-hospitality",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What are your check-in and check-out times?", "Do you offer parking, breakfast, or airport transfers?", "Are pets allowed at your property?", "What is your booking cancellation policy?")
        ),
        IndustryPresetModel(
            id = "tourism-services",
            categoryId = "hospitality-tourism",
            label = "Tourism Services",
            alternativeNames = listOf("Destination Management & Concierge"),
            aliases = listOf("dmc", "concierge", "transfers", "attractions", "visitor services"),
            legacyIds = emptyList(),
            templateId = "hospitality-tourism",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What are your check-in and check-out times?", "What room types or tour packages do you offer?", "Do you allow pets or provide airport transfers?", "What is your cancellation policy?")
        ),
        IndustryPresetModel(
            id = "plumbing",
            categoryId = "home-field-services",
            label = "Plumbing",
            alternativeNames = listOf("Plumbers & Home Services"),
            aliases = listOf("plumber", "pipe leak", "drain cleaning", "water heater", "emergency plumber"),
            legacyIds = listOf("plumber", "Plumbers & Home Services"),
            templateId = "plumbing-hvac",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Do you handle emergency pipe leaks or blocked drains?", "Which postcodes or areas do your plumbers cover?", "How does your call-out fee or quotation work?", "What slots are available for a service visit?")
        ),
        IndustryPresetModel(
            id = "electrical-services",
            categoryId = "home-field-services",
            label = "Electrical Services",
            alternativeNames = listOf("Licensed Electricians"),
            aliases = listOf("electrician", "wiring", "breaker panel", "ev wallbox", "power outage"),
            legacyIds = emptyList(),
            templateId = "plumbing-hvac",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which areas do you cover and do you offer emergency service?", "What are your call-out or diagnostic fees?", "How do I book a technician visit?", "Which systems or brands do you service?")
        ),
        IndustryPresetModel(
            id = "hvac-services",
            categoryId = "home-field-services",
            label = "HVAC Services",
            alternativeNames = listOf("Heating, Ventilation & Air Conditioning"),
            aliases = listOf("ac repair", "air conditioning", "furnace", "heat pump", "duct cleaning", "boiler"),
            legacyIds = emptyList(),
            templateId = "plumbing-hvac",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which areas do you cover and do you offer emergency service?", "What are your call-out or diagnostic fees?", "How do I book a technician visit?", "Which systems or brands do you service?")
        ),
        IndustryPresetModel(
            id = "cleaning-services",
            categoryId = "home-field-services",
            label = "Cleaning Services",
            alternativeNames = listOf("Residential & Commercial Cleaning"),
            aliases = listOf("maid service", "deep clean", "office cleaning", "end of tenancy", "carpet cleaning"),
            legacyIds = emptyList(),
            templateId = "home-field-services",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which areas do you service and what are your hours?", "How do call-out fees and estimates work?", "Can I book a technician visit for tomorrow?", "How do you handle urgent repair requests?")
        ),
        IndustryPresetModel(
            id = "pest-control",
            categoryId = "home-field-services",
            label = "Pest Control",
            alternativeNames = listOf("Exterminator & Termite Management"),
            aliases = listOf("exterminator", "termite", "rodent", "bed bugs", "fumigation"),
            legacyIds = emptyList(),
            templateId = "home-field-services",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which areas do you service and what are your hours?", "How do call-out fees and estimates work?", "Can I book a technician visit for tomorrow?", "How do you handle urgent repair requests?")
        ),
        IndustryPresetModel(
            id = "home-renovation",
            categoryId = "home-field-services",
            label = "Home Renovation",
            alternativeNames = listOf("Remodeling & Handyman Services"),
            aliases = listOf("remodeling", "kitchen remodel", "bathroom renovation", "painting", "handyman", "carpentry"),
            legacyIds = emptyList(),
            templateId = "home-field-services",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which areas do you service and what are your hours?", "How do call-out fees and estimates work?", "Can I book a technician visit for tomorrow?", "How do you handle urgent repair requests?")
        ),
        IndustryPresetModel(
            id = "appliance-repair",
            categoryId = "home-field-services",
            label = "Appliance Repair",
            alternativeNames = listOf("Home Appliance Technicians"),
            aliases = listOf("washing machine repair", "fridge repair", "dishwasher", "oven repair"),
            legacyIds = emptyList(),
            templateId = "plumbing-hvac",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which areas do you cover and do you offer emergency service?", "What are your call-out or diagnostic fees?", "How do I book a technician visit?", "Which systems or brands do you service?")
        ),
        IndustryPresetModel(
            id = "landscaping",
            categoryId = "home-field-services",
            label = "Landscaping",
            alternativeNames = listOf("Lawn Care & Garden Design"),
            aliases = listOf("lawn care", "gardening", "tree trimming", "hardscaping", "irrigation"),
            legacyIds = emptyList(),
            templateId = "home-field-services",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which areas do you service and what are your hours?", "How do call-out fees and estimates work?", "Can I book a technician visit for tomorrow?", "How do you handle urgent repair requests?")
        ),
        IndustryPresetModel(
            id = "security-services",
            categoryId = "home-field-services",
            label = "Security Services",
            alternativeNames = listOf("CCTV, Alarms & Guarding"),
            aliases = listOf("cctv", "alarm monitoring", "access control", "security guard"),
            legacyIds = emptyList(),
            templateId = "home-field-services",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which areas do you service and what are your hours?", "How do call-out fees and estimates work?", "Can I book a technician visit for tomorrow?", "How do you handle urgent repair requests?")
        ),
        IndustryPresetModel(
            id = "moving-services",
            categoryId = "home-field-services",
            label = "Moving Services",
            alternativeNames = listOf("Packers & Movers / Relocation"),
            aliases = listOf("movers", "packers and movers", "relocation", "home shifting", "storage"),
            legacyIds = emptyList(),
            templateId = "home-field-services",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which areas do you service and what are your hours?", "How do call-out fees and estimates work?", "Can I book a technician visit for tomorrow?", "How do you handle urgent repair requests?")
        ),
        IndustryPresetModel(
            id = "event-management",
            categoryId = "events-entertainment",
            label = "Event Management",
            alternativeNames = listOf("Corporate & Social Event Planners"),
            aliases = listOf("event planner", "conference organizer", "corporate events", "gala"),
            legacyIds = emptyList(),
            templateId = "events-entertainment",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What packages and pricing options do you offer?", "How do I check availability and book a tour or consultation?", "What is your deposit and cancellation policy?", "What details do you need to send a custom quote?")
        ),
        IndustryPresetModel(
            id = "wedding-planning",
            categoryId = "events-entertainment",
            label = "Wedding Planning",
            alternativeNames = listOf("Bridal & Destination Wedding Planners"),
            aliases = listOf("wedding planner", "bridal coordinator", "destination wedding", "mandap", "decor"),
            legacyIds = emptyList(),
            templateId = "events-entertainment",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What packages and pricing options do you offer?", "How do I check availability and book a tour or consultation?", "What is your deposit and cancellation policy?", "What details do you need to send a custom quote?")
        ),
        IndustryPresetModel(
            id = "photography",
            categoryId = "events-entertainment",
            label = "Photography",
            alternativeNames = listOf("Photography Studio & Portrait Artist"),
            aliases = listOf("photographer", "wedding photography", "headshots", "product photography", "family shoot"),
            legacyIds = emptyList(),
            templateId = "events-entertainment",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What packages and pricing options do you offer?", "How do I check availability and book a tour or consultation?", "What is your deposit and cancellation policy?", "What details do you need to send a custom quote?")
        ),
        IndustryPresetModel(
            id = "videography",
            categoryId = "events-entertainment",
            label = "Videography",
            alternativeNames = listOf("Video Production & Filmmaking"),
            aliases = listOf("videographer", "commercial video", "wedding film", "drone video", "post production"),
            legacyIds = emptyList(),
            templateId = "events-entertainment",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What packages and pricing options do you offer?", "How do I check availability and book a tour or consultation?", "What is your deposit and cancellation policy?", "What details do you need to send a custom quote?")
        ),
        IndustryPresetModel(
            id = "event-venue",
            categoryId = "events-entertainment",
            label = "Event Venue",
            alternativeNames = listOf("Banquet Hall & Conference Space"),
            aliases = listOf("banquet", "wedding venue", "conference hall", "party venue", "auditorium"),
            legacyIds = emptyList(),
            templateId = "events-entertainment",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What packages and pricing options do you offer?", "How do I check availability and book a tour or consultation?", "What is your deposit and cancellation policy?", "What details do you need to send a custom quote?")
        ),
        IndustryPresetModel(
            id = "music-studio",
            categoryId = "events-entertainment",
            label = "Music Studio",
            alternativeNames = listOf("Recording, Mixing & Rehearsal Studio"),
            aliases = listOf("recording studio", "podcast studio", "mixing", "mastering", "rehearsal room"),
            legacyIds = emptyList(),
            templateId = "events-entertainment",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What packages and pricing options do you offer?", "How do I check availability and book a tour or consultation?", "What is your deposit and cancellation policy?", "What details do you need to send a custom quote?")
        ),
        IndustryPresetModel(
            id = "entertainment-company",
            categoryId = "events-entertainment",
            label = "Entertainment Company",
            alternativeNames = listOf("Live Entertainment, DJs & Talent Agency"),
            aliases = listOf("dj", "live band", "magician", "mc", "performers", "talent"),
            legacyIds = emptyList(),
            templateId = "events-entertainment",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What packages and pricing options do you offer?", "How do I check availability and book a tour or consultation?", "What is your deposit and cancellation policy?", "What details do you need to send a custom quote?")
        ),
        IndustryPresetModel(
            id = "gaming-centre",
            categoryId = "events-entertainment",
            label = "Gaming Centre",
            alternativeNames = listOf("Esports Arena, Arcade & VR Lounge"),
            aliases = listOf("esports", "vr arcade", "gaming cafe", "lan centre", "birthday party gaming"),
            legacyIds = emptyList(),
            templateId = "events-entertainment",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What packages and pricing options do you offer?", "How do I check availability and book a tour or consultation?", "What is your deposit and cancellation policy?", "What details do you need to send a custom quote?")
        ),
        IndustryPresetModel(
            id = "sports-club",
            categoryId = "events-entertainment",
            label = "Sports Club",
            alternativeNames = listOf("Racquet, Golf, Swim or Athletic Club"),
            aliases = listOf("tennis club", "padel", "badminton", "pickleball", "swimming", "court booking", "turf"),
            legacyIds = emptyList(),
            templateId = "events-entertainment",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What packages and pricing options do you offer?", "How do I check availability and book a tour or consultation?", "What is your deposit and cancellation policy?", "What details do you need to send a custom quote?")
        ),
        IndustryPresetModel(
            id = "manufacturing-company",
            categoryId = "manufacturing-industrial",
            label = "Manufacturing Company",
            alternativeNames = listOf("Contract & Custom Manufacturer"),
            aliases = listOf("oem", "odm", "factory", "production", "rfq", "moq", "contract manufacturing"),
            legacyIds = emptyList(),
            templateId = "manufacturing-industrial",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What manufacturing capabilities and certifications do you hold?", "What are your minimum order quantities and lead times?", "What information do you need for an RFQ?", "How do we schedule a call with your engineering sales team?")
        ),
        IndustryPresetModel(
            id = "industrial-equipment",
            categoryId = "manufacturing-industrial",
            label = "Industrial Equipment",
            alternativeNames = listOf("Machinery & Heavy Equipment Supplier"),
            aliases = listOf("cnc", "machinery", "pumps", "compressors", "forklifts", "spare parts"),
            legacyIds = emptyList(),
            templateId = "manufacturing-industrial",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What manufacturing capabilities and certifications do you hold?", "What are your minimum order quantities and lead times?", "What information do you need for an RFQ?", "How do we schedule a call with your engineering sales team?")
        ),
        IndustryPresetModel(
            id = "textile-manufacturing",
            categoryId = "manufacturing-industrial",
            label = "Textile Manufacturing",
            alternativeNames = listOf("Apparel, Fabric & Garment Mill"),
            aliases = listOf("garments", "fabric", "cut and sew", "private label clothing", "embroidery"),
            legacyIds = emptyList(),
            templateId = "manufacturing-industrial",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What manufacturing capabilities and certifications do you hold?", "What are your minimum order quantities and lead times?", "What information do you need for an RFQ?", "How do we schedule a call with your engineering sales team?")
        ),
        IndustryPresetModel(
            id = "electronics-manufacturing",
            categoryId = "manufacturing-industrial",
            label = "Electronics Manufacturing",
            alternativeNames = listOf("PCB Assembly & EMS Provider"),
            aliases = listOf("pcb", "pcba", "ems", "hardware manufacturing", "bom"),
            legacyIds = emptyList(),
            templateId = "manufacturing-industrial",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What manufacturing capabilities and certifications do you hold?", "What are your minimum order quantities and lead times?", "What information do you need for an RFQ?", "How do we schedule a call with your engineering sales team?")
        ),
        IndustryPresetModel(
            id = "automotive-manufacturing",
            categoryId = "manufacturing-industrial",
            label = "Automotive Manufacturing",
            alternativeNames = listOf("Auto Parts & Tier Supplier"),
            aliases = listOf("auto components", "oem parts", "precision machining", "automobile"),
            legacyIds = emptyList(),
            templateId = "manufacturing-industrial",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What manufacturing capabilities and certifications do you hold?", "What are your minimum order quantities and lead times?", "What information do you need for an RFQ?", "How do we schedule a call with your engineering sales team?")
        ),
        IndustryPresetModel(
            id = "food-processing",
            categoryId = "manufacturing-industrial",
            label = "Food Processing",
            alternativeNames = listOf("Co-Packing & Food Production"),
            aliases = listOf("co-packer", "beverage bottling", "private label food", "haccp"),
            legacyIds = emptyList(),
            templateId = "manufacturing-industrial",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What manufacturing capabilities and certifications do you hold?", "What are your minimum order quantities and lead times?", "What information do you need for an RFQ?", "How do we schedule a call with your engineering sales team?")
        ),
        IndustryPresetModel(
            id = "industrial-services",
            categoryId = "manufacturing-industrial",
            label = "Industrial Services",
            alternativeNames = listOf("Plant Maintenance, Calibration & Fabrication"),
            aliases = listOf("welding", "calibration", "shutdown maintenance", "plant repair"),
            legacyIds = emptyList(),
            templateId = "manufacturing-industrial",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What manufacturing capabilities and certifications do you hold?", "What are your minimum order quantities and lead times?", "What information do you need for an RFQ?", "How do we schedule a call with your engineering sales team?")
        ),
        IndustryPresetModel(
            id = "logistics-company",
            categoryId = "logistics-transportation",
            label = "Logistics Company",
            alternativeNames = listOf("3PL & Integrated Logistics"),
            aliases = listOf("3pl", "shipping", "dispatch", "customs", "freight forwarding"),
            legacyIds = emptyList(),
            templateId = "logistics-transportation",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which routes and shipping modes do you cover?", "What details do you need for a freight or delivery quote?", "What are your daily pickup cutoff times?", "How do I escalate a delayed or damaged shipment?")
        ),
        IndustryPresetModel(
            id = "courier-services",
            categoryId = "logistics-transportation",
            label = "Courier Services",
            alternativeNames = listOf("Parcel & Same-Day Express Delivery"),
            aliases = listOf("parcel", "same day delivery", "last mile", "pickup"),
            legacyIds = emptyList(),
            templateId = "logistics-transportation",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which routes and shipping modes do you cover?", "What details do you need for a freight or delivery quote?", "What are your daily pickup cutoff times?", "How do I escalate a delayed or damaged shipment?")
        ),
        IndustryPresetModel(
            id = "freight-services",
            categoryId = "logistics-transportation",
            label = "Freight Services",
            alternativeNames = listOf("Air, Ocean & Road Freight (FTL/LTL)"),
            aliases = listOf("ftl", "ltl", "ocean freight", "air cargo", "container", "customs clearance"),
            legacyIds = emptyList(),
            templateId = "logistics-transportation",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which routes and shipping modes do you cover?", "What details do you need for a freight or delivery quote?", "What are your daily pickup cutoff times?", "How do I escalate a delayed or damaged shipment?")
        ),
        IndustryPresetModel(
            id = "transportation-company",
            categoryId = "logistics-transportation",
            label = "Transportation Company",
            alternativeNames = listOf("Passenger Shuttle, Coach & Charter"),
            aliases = listOf("shuttle", "bus charter", "airport transfer", "corporate transport"),
            legacyIds = emptyList(),
            templateId = "logistics-transportation",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which routes and shipping modes do you cover?", "What details do you need for a freight or delivery quote?", "What are your daily pickup cutoff times?", "How do I escalate a delayed or damaged shipment?")
        ),
        IndustryPresetModel(
            id = "warehousing",
            categoryId = "logistics-transportation",
            label = "Warehousing",
            alternativeNames = listOf("Fulfillment, Cold Storage & Pallet Warehousing"),
            aliases = listOf("fulfillment center", "cold storage", "pallet storage", "pick and pack"),
            legacyIds = emptyList(),
            templateId = "logistics-transportation",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which routes and shipping modes do you cover?", "What details do you need for a freight or delivery quote?", "What are your daily pickup cutoff times?", "How do I escalate a delayed or damaged shipment?")
        ),
        IndustryPresetModel(
            id = "supply-chain-services",
            categoryId = "logistics-transportation",
            label = "Supply Chain Services",
            alternativeNames = listOf("Procurement & Supply Chain Advisory"),
            aliases = listOf("sourcing", "inventory optimization", "procurement"),
            legacyIds = emptyList(),
            templateId = "logistics-transportation",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which routes and shipping modes do you cover?", "What details do you need for a freight or delivery quote?", "What are your daily pickup cutoff times?", "How do I escalate a delayed or damaged shipment?")
        ),
        IndustryPresetModel(
            id = "fleet-management",
            categoryId = "logistics-transportation",
            label = "Fleet Management",
            alternativeNames = listOf("Commercial Fleet Leasing & Telematics"),
            aliases = listOf("telematics", "gps tracking", "commercial vans", "fleet maintenance"),
            legacyIds = emptyList(),
            templateId = "logistics-transportation",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which routes and shipping modes do you cover?", "What details do you need for a freight or delivery quote?", "What are your daily pickup cutoff times?", "How do I escalate a delayed or damaged shipment?")
        ),
        IndustryPresetModel(
            id = "agriculture",
            categoryId = "agriculture-environment",
            label = "Agriculture",
            alternativeNames = listOf("Farming, Agribusiness & Produce Supply"),
            aliases = listOf("farm", "crop", "produce wholesale", "organic farm", "seeds"),
            legacyIds = emptyList(),
            templateId = "agriculture-environment",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which areas do you cover for delivery or site visits?", "What products or solutions do you offer?", "How do I book a consultation or site assessment?", "What are your minimum orders or subscription policies?")
        ),
        IndustryPresetModel(
            id = "agritech",
            categoryId = "agriculture-environment",
            label = "AgriTech",
            alternativeNames = listOf("Precision Farming & Smart Agriculture"),
            aliases = listOf("drones", "soil sensors", "farm software", "hydroponics", "irrigation tech"),
            legacyIds = emptyList(),
            templateId = "agriculture-environment",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which areas do you cover for delivery or site visits?", "What products or solutions do you offer?", "How do I book a consultation or site assessment?", "What are your minimum orders or subscription policies?")
        ),
        IndustryPresetModel(
            id = "dairy-farming",
            categoryId = "agriculture-environment",
            label = "Dairy Farming",
            alternativeNames = listOf("Dairy Farm & Fresh Milk Delivery"),
            aliases = listOf("fresh milk", "a2 milk", "cheese", "ghee", "dairy subscription"),
            legacyIds = emptyList(),
            templateId = "agriculture-environment",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which areas do you cover for delivery or site visits?", "What products or solutions do you offer?", "How do I book a consultation or site assessment?", "What are your minimum orders or subscription policies?")
        ),
        IndustryPresetModel(
            id = "nursery-gardening",
            categoryId = "agriculture-environment",
            label = "Nursery & Gardening",
            alternativeNames = listOf("Plant Nursery & Garden Centre"),
            aliases = listOf("plants", "saplings", "pots", "indoor plants", "garden center"),
            legacyIds = emptyList(),
            templateId = "agriculture-environment",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which areas do you cover for delivery or site visits?", "What products or solutions do you offer?", "How do I book a consultation or site assessment?", "What are your minimum orders or subscription policies?")
        ),
        IndustryPresetModel(
            id = "agricultural-equipment",
            categoryId = "agriculture-environment",
            label = "Agricultural Equipment",
            alternativeNames = listOf("Tractors, Implements & Farm Machinery"),
            aliases = listOf("tractor", "harvester", "sprayer", "farm tools", "spare parts"),
            legacyIds = emptyList(),
            templateId = "agriculture-environment",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which areas do you cover for delivery or site visits?", "What products or solutions do you offer?", "How do I book a consultation or site assessment?", "What are your minimum orders or subscription policies?")
        ),
        IndustryPresetModel(
            id = "renewable-energy",
            categoryId = "agriculture-environment",
            label = "Renewable Energy",
            alternativeNames = listOf("Solar, Battery Storage & Clean Energy"),
            aliases = listOf("solar panels", "solar installation", "rooftop solar", "battery storage", "clean energy", "wind"),
            legacyIds = emptyList(),
            templateId = "agriculture-environment",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which areas do you cover for delivery or site visits?", "What products or solutions do you offer?", "How do I book a consultation or site assessment?", "What are your minimum orders or subscription policies?")
        ),
        IndustryPresetModel(
            id = "environmental-services",
            categoryId = "agriculture-environment",
            label = "Environmental Services",
            alternativeNames = listOf("Waste Management, Recycling & ESG Audits"),
            aliases = listOf("recycling", "waste pickup", "water treatment", "eia", "esg"),
            legacyIds = emptyList(),
            templateId = "agriculture-environment",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("Which areas do you cover for delivery or site visits?", "What products or solutions do you offer?", "How do I book a consultation or site assessment?", "What are your minimum orders or subscription policies?")
        ),
        IndustryPresetModel(
            id = "media-company",
            categoryId = "media-communications",
            label = "Media Company",
            alternativeNames = listOf("Digital Media & Production Network"),
            aliases = listOf("media house", "production", "sponsorships", "brand partnerships"),
            legacyIds = emptyList(),
            templateId = "media-communications",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("How do brands advertise or partner with your team?", "How can I book a PR or media consultation?", "What are your submission or subscription guidelines?", "Who handles urgent press inquiries?")
        ),
        IndustryPresetModel(
            id = "publishing",
            categoryId = "media-communications",
            label = "Publishing",
            alternativeNames = listOf("Book, Magazine & Digital Publisher"),
            aliases = listOf("books", "magazine", "subscriptions", "manuscript", "editorial"),
            legacyIds = emptyList(),
            templateId = "media-communications",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("How do brands advertise or partner with your team?", "How can I book a PR or media consultation?", "What are your submission or subscription guidelines?", "Who handles urgent press inquiries?")
        ),
        IndustryPresetModel(
            id = "news-agency",
            categoryId = "media-communications",
            label = "News Agency",
            alternativeNames = listOf("Newsroom & Press Desk"),
            aliases = listOf("press", "journalism", "news tips", "syndication"),
            legacyIds = emptyList(),
            templateId = "media-communications",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("How do brands advertise or partner with your team?", "How can I book a PR or media consultation?", "What are your submission or subscription guidelines?", "Who handles urgent press inquiries?")
        ),
        IndustryPresetModel(
            id = "content-creator",
            categoryId = "media-communications",
            label = "Content Creator",
            alternativeNames = listOf("Creator Brand, YouTuber & Podcaster"),
            aliases = listOf("influencer", "youtuber", "podcaster", "ugc creator", "brand deal"),
            legacyIds = emptyList(),
            templateId = "media-communications",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("How do brands advertise or partner with your team?", "How can I book a PR or media consultation?", "What are your submission or subscription guidelines?", "Who handles urgent press inquiries?")
        ),
        IndustryPresetModel(
            id = "advertising-agency",
            categoryId = "media-communications",
            label = "Advertising Agency",
            alternativeNames = listOf("Ad Buying & Campaign Studio"),
            aliases = listOf("media buying", "ooh", "tv ads", "commercials", "ad campaigns"),
            legacyIds = emptyList(),
            templateId = "digital-marketing-agency",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What marketing services do you offer?", "What details do you need to prepare a campaign proposal?", "How can I book a strategy discovery call?", "Do you require minimum retainers or ad spend?")
        ),
        IndustryPresetModel(
            id = "public-relations",
            categoryId = "media-communications",
            label = "Public Relations",
            alternativeNames = listOf("PR & Crisis Communications Firm"),
            aliases = listOf("pr agency", "press coverage", "communications", "media relations"),
            legacyIds = emptyList(),
            templateId = "digital-marketing-agency",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What marketing services do you offer?", "What details do you need to prepare a campaign proposal?", "How can I book a strategy discovery call?", "Do you require minimum retainers or ad spend?")
        ),
        IndustryPresetModel(
            id = "broadcasting",
            categoryId = "media-communications",
            label = "Broadcasting",
            alternativeNames = listOf("TV, Radio & Streaming Studio"),
            aliases = listOf("radio", "television", "livestreaming", "broadcast"),
            legacyIds = emptyList(),
            templateId = "media-communications",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("How do brands advertise or partner with your team?", "How can I book a PR or media consultation?", "What are your submission or subscription guidelines?", "Who handles urgent press inquiries?")
        ),
        IndustryPresetModel(
            id = "ngo",
            categoryId = "nonprofits-organizations",
            label = "NGO",
            alternativeNames = listOf("Non-Governmental Organization"),
            aliases = listOf("nonprofit", "non-profit", "social impact", "volunteer", "grant"),
            legacyIds = emptyList(),
            templateId = "nonprofits-organizations",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What programs or services do you provide?", "How can I volunteer or support your organization?", "What are your operating hours and contact details?", "How do memberships or appointments work?")
        ),
        IndustryPresetModel(
            id = "charitable-organization",
            categoryId = "nonprofits-organizations",
            label = "Charitable Organization",
            alternativeNames = listOf("Charity & Foundation"),
            aliases = listOf("charity", "foundation", "fundraising", "donations", "philanthropy"),
            legacyIds = emptyList(),
            templateId = "nonprofits-organizations",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What programs or services do you provide?", "How can I volunteer or support your organization?", "What are your operating hours and contact details?", "How do memberships or appointments work?")
        ),
        IndustryPresetModel(
            id = "community-organization",
            categoryId = "nonprofits-organizations",
            label = "Community Organization",
            alternativeNames = listOf("Civic, Youth or Neighbourhood Group"),
            aliases = listOf("club", "civic center", "neighbourhood group", "meetup"),
            legacyIds = emptyList(),
            templateId = "nonprofits-organizations",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What programs or services do you provide?", "How can I volunteer or support your organization?", "What are your operating hours and contact details?", "How do memberships or appointments work?")
        ),
        IndustryPresetModel(
            id = "religious-organization",
            categoryId = "nonprofits-organizations",
            label = "Religious Organization",
            alternativeNames = listOf("Church, Mosque, Temple & Faith Community"),
            aliases = listOf("church", "temple", "mosque", "synagogue", "gurdwara", "service times"),
            legacyIds = emptyList(),
            templateId = "nonprofits-organizations",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What programs or services do you provide?", "How can I volunteer or support your organization?", "What are your operating hours and contact details?", "How do memberships or appointments work?")
        ),
        IndustryPresetModel(
            id = "professional-association",
            categoryId = "nonprofits-organizations",
            label = "Professional Association",
            alternativeNames = listOf("Trade Body, Guild & Chamber of Commerce"),
            aliases = listOf("chamber of commerce", "guild", "trade association", "member directory"),
            legacyIds = emptyList(),
            templateId = "nonprofits-organizations",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What programs or services do you provide?", "How can I volunteer or support your organization?", "What are your operating hours and contact details?", "How do memberships or appointments work?")
        ),
        IndustryPresetModel(
            id = "government-public-services",
            categoryId = "nonprofits-organizations",
            label = "Government & Public Services",
            alternativeNames = listOf("Municipal Desk & Public Administration"),
            aliases = listOf("municipality", "council", "city hall", "public office", "citizen desk"),
            legacyIds = emptyList(),
            templateId = "nonprofits-organizations",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What programs or services do you provide?", "How can I volunteer or support your organization?", "What are your operating hours and contact details?", "How do memberships or appointments work?")
        ),
        IndustryPresetModel(
            id = "general-business",
            categoryId = "other",
            label = "General Business",
            alternativeNames = listOf("Other Service Business", "Other Commercial Business"),
            aliases = listOf("other", "general", "general service", "service business", "smb", "sme"),
            legacyIds = listOf("Other", "General", "General Service", "Service Business", "Other Service Business", "Other Commercial Business"),
            templateId = "general-business",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What services or products do you offer?", "What are your operating hours and location?", "How do I book an appointment or request a quote?", "What is your cancellation or refund policy?")
        ),
        IndustryPresetModel(
            id = "independent-professional",
            categoryId = "other",
            label = "Independent Professional",
            alternativeNames = listOf("Solo Practitioner & Specialist"),
            aliases = listOf("solo", "practitioner", "independent", "sole proprietor"),
            legacyIds = emptyList(),
            templateId = "general-business",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What services or products do you offer?", "What are your opening hours and location?", "How do I book an appointment or request a quote?", "What is your cancellation or refund policy?")
        ),
        IndustryPresetModel(
            id = "freelancer",
            categoryId = "other",
            label = "Freelancer",
            alternativeNames = listOf("Independent Contractor & Creator"),
            aliases = listOf("contractor", "freelance", "gig", "retainer", "project work"),
            legacyIds = emptyList(),
            templateId = "general-business",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What services or products do you offer?", "What are your opening hours and location?", "How do I book an appointment or request a quote?", "What is your cancellation or refund policy?")
        ),
        IndustryPresetModel(
            id = "custom-industry",
            categoryId = "other",
            label = "Custom Industry",
            alternativeNames = listOf("Unique / Specialized Business Type"),
            aliases = listOf("custom", "niche", "specialized", "unique business"),
            legacyIds = emptyList(),
            templateId = "general-business",
            templateVersion = "2026.12.1",
            suggestedQuestions = listOf("What services or products do you offer?", "What are your opening hours and location?", "How do I book an appointment or request a quote?", "What is your cancellation or refund policy?")
        )
    )

    private val categoryMap: Map<String, IndustryCategoryModel> by lazy {
        categories.associateBy { it.id }
    }

    fun categoryFor(categoryId: String): IndustryCategoryModel? = categoryMap[categoryId]

    fun byCategory(categoryId: String): List<IndustryPresetModel> =
        industries.filter { it.categoryId == categoryId }

    private fun normalize(value: String): String {
        val sb = StringBuilder()
        var prevSpace = true
        for (ch in value.lowercase().replace("&", " and ")) {
            val keep = ch in 'a'..'z' || ch in '0'..'9' || ch == '-'
            if (keep) {
                sb.append(ch)
                prevSpace = false
            } else if (!prevSpace) {
                sb.append(' ')
                prevSpace = true
            }
        }
        return sb.toString().trim()
    }

    private fun editDistance(a: String, b: String): Int {
        if (a == b) return 0
        val la = a.length
        val lb = b.length
        if (abs(la - lb) > 3) return 4
        val dp = IntArray(lb + 1) { it }
        for (i in 1..la) {
            var prev = dp[0]
            dp[0] = i
            for (j in 1..lb) {
                val temp = dp[j]
                val cost = if (a[i - 1] == b[j - 1]) 0 else 1
                dp[j] = min(min(dp[j] + 1, dp[j - 1] + 1), prev + cost)
                prev = temp
            }
        }
        return dp[lb]
    }

    private fun scoreField(qNorm: String, qTokens: List<String>, candidate: String): Int {
        val cNorm = normalize(candidate)
        if (cNorm.isEmpty()) return 0
        if (cNorm == qNorm) return 100
        if (cNorm.startsWith(qNorm)) return 85
        if (cNorm.contains(qNorm)) return 72

        val cTokens = cNorm.split(' ', '-').filter { it.length >= 2 }
        if (qTokens.isEmpty() || cTokens.isEmpty()) return 0

        var matched = 0
        var total = 0
        for (qt in qTokens) {
            var best = 0
            for (ct in cTokens) {
                if (ct == qt) {
                    best = maxOf(best, 65)
                } else if (ct.startsWith(qt) || qt.startsWith(ct)) {
                    best = maxOf(best, 52)
                } else {
                    val maxLen = maxOf(qt.length, ct.length)
                    val threshold = when {
                        maxLen <= 3 -> 0
                        maxLen <= 6 -> 1
                        else -> 2
                    }
                    if (threshold > 0) {
                        val d = editDistance(qt, ct)
                        if (d <= threshold) {
                            best = maxOf(best, if (d == 1) 42 else 30)
                        }
                    }
                }
            }
            if (best > 0) {
                matched++
                total += best
            }
        }
        if (matched == 0) return 0
        val coverage = matched.toDouble() / qTokens.size.toDouble()
        if (qTokens.size > 1 && coverage < 0.5) return 0
        return ((total.toDouble() / qTokens.size.toDouble()) * coverage).toInt()
    }

    fun resolveIndustry(input: String?): IndustryPresetModel? {
        if (input.isNullOrBlank()) return null
        val trimmed = input.trim()
        industries.firstOrNull { it.id == trimmed }?.let { return it }

        val norm = normalize(trimmed)
        for (ind in industries) {
            if (normalize(ind.label) == norm) return ind
            if (ind.legacyIds.any { it.equals(trimmed, ignoreCase = true) || normalize(it) == norm }) return ind
            if (ind.alternativeNames.any { normalize(it) == norm }) return ind
        }
        for (ind in industries) {
            if (ind.aliases.any { normalize(it) == norm }) return ind
        }
        return null
    }

    fun search(query: String, categoryId: String? = null, limit: Int = 50): List<IndustryPresetModel> {
        val qNorm = normalize(query)
        val pool = if (categoryId != null) byCategory(categoryId) else industries
        if (qNorm.isEmpty()) return pool.take(limit)

        val qTokens = qNorm.split(' ', '-').filter { it.length >= 2 }
        return pool.mapNotNull { ind ->
            val catLabel = categoryMap[ind.categoryId]?.label ?: ""
            val labelScore = scoreField(qNorm, qTokens, ind.label)
            val idScore = scoreField(qNorm, qTokens, ind.id.replace('-', ' '))
            val altScore = ind.alternativeNames.maxOfOrNull { scoreField(qNorm, qTokens, it) } ?: 0
            val aliasScore = ind.aliases.maxOfOrNull { scoreField(qNorm, qTokens, it) } ?: 0
            val legacyScore = ind.legacyIds.maxOfOrNull { scoreField(qNorm, qTokens, it) } ?: 0
            val catScore = (scoreField(qNorm, qTokens, catLabel) * 0.72).toInt()

            val best = listOf(
                labelScore,
                idScore,
                (altScore * 0.96).toInt(),
                (aliasScore * 0.94).toInt(),
                (legacyScore * 0.90).toInt(),
                catScore
            ).max()

            if (best >= 26) ind to best else null
        }
            .sortedWith(compareByDescending<Pair<IndustryPresetModel, Int>> { it.second }.thenBy { it.first.label })
            .take(limit)
            .map { it.first }
    }
}
