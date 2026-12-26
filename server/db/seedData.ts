import type {
  AdminUser,
  Appointment,
  AppointmentStatusHistory,
  AuditLog,
  BusinessHoursEntry,
  Customer,
  CustomerNote,
  LoginAttempt,
  ResourceReservation,
  SalonHoliday,
  SalonSettings,
  ServiceCategory,
  ServiceItem,
  StaffBreak,
  StaffLeave,
  StaffMember,
  StaffSchedule,
} from '../../shared/types';
import {
  addDaysToDateStr,
  karachiToUtcIso,
  minutesToTimeStr,
  timeStrToMinutes,
  todayKarachiDateStr,
} from '../../shared/phone';

export const IMG_HERO = '/src/assets/images/hero_salon_interior_1798280880800.jpg';
export const IMG_BRIDAL = '/src/assets/images/service_bridal_makeup_1798280879632.jpg';
export const IMG_HAIR = '/src/assets/images/service_hair_styling_1798280878604.jpg';
export const IMG_FACIAL = '/src/assets/images/service_facial_skincare_1798280881707.jpg';
export const IMG_NAILS = '/src/assets/images/service_nail_care_1798280880121.jpg';
export const IMG_PARTY = '/src/assets/images/service_party_makeup_1798280879559.jpg';

export interface DataSnapshot {
  admins: AdminUser[];
  categories: ServiceCategory[];
  services: ServiceItem[];
  staff: StaffMember[];
  staffSchedules: StaffSchedule[];
  staffBreaks: StaffBreak[];
  staffLeaves: StaffLeave[];
  customers: Customer[];
  customerNotes: CustomerNote[];
  appointments: Appointment[];
  appointmentStatusHistory: AppointmentStatusHistory[];
  resourceReservations: ResourceReservation[];
  holidays: SalonHoliday[];
  settings: SalonSettings;
  auditLogs: AuditLog[];
  loginAttempts: LoginAttempt[];
}

export function buildReservationBuckets(
  staffId: string,
  appointmentId: string,
  startUtc: string,
  bufferedEndUtc: string,
  createdAt: string
): ResourceReservation[] {
  const bucketMs = 5 * 60 * 1000;
  const startMs = new Date(startUtc).getTime();
  const endMs = new Date(bufferedEndUtc).getTime();
  const firstBucket = Math.floor(startMs / bucketMs) * bucketMs;
  const reservations: ResourceReservation[] = [];

  for (let t = firstBucket; t < endMs; t += bucketMs) {
    reservations.push({
      id: `res_${appointmentId}_${t}`,
      appointmentId,
      staffId,
      slotKey: `${staffId}:${t}`,
      startUtc,
      bufferedEndUtc,
      createdAt,
    });
  }
  return reservations;
}

export function createDemoSnapshot(): DataSnapshot {
  const nowIso = new Date().toISOString();
  const today = todayKarachiDateStr();

  const businessHours: BusinessHoursEntry[] = [
    { dayOfWeek: 0, isOpen: false, openTime: '11:00', closeTime: '20:00' }, // Sunday closed
    { dayOfWeek: 1, isOpen: true, openTime: '10:00', closeTime: '20:00' },
    { dayOfWeek: 2, isOpen: true, openTime: '10:00', closeTime: '20:00' },
    { dayOfWeek: 3, isOpen: true, openTime: '10:00', closeTime: '20:00' },
    { dayOfWeek: 4, isOpen: true, openTime: '10:00', closeTime: '21:00' },
    { dayOfWeek: 5, isOpen: true, openTime: '11:00', closeTime: '21:00' },
    { dayOfWeek: 6, isOpen: true, openTime: '10:00', closeTime: '21:00' },
  ];

  const categories: ServiceCategory[] = [
    {
      id: 'cat_hair_care',
      slug: 'hair-care',
      name: 'Hair Care',
      description: 'Restorative cuts, keratin infusions, and nourishing scalp treatments.',
      image: IMG_HAIR,
      displayOrder: 1,
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'cat_hair_styling',
      slug: 'hair-styling',
      name: 'Hair Styling',
      description: 'Editorial blowouts, effortless waves, and occasion updos.',
      image: IMG_HAIR,
      displayOrder: 2,
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'cat_makeup',
      slug: 'makeup',
      name: 'Makeup',
      description: 'Luminous soft glam, evening artistry, and camera-ready finishes.',
      image: IMG_PARTY,
      displayOrder: 3,
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'cat_bridal',
      slug: 'bridal-services',
      name: 'Bridal Services',
      description: 'Signature Barat, Walima, and Mehndi artistry tailored to each bride.',
      image: IMG_BRIDAL,
      displayOrder: 4,
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'cat_facial',
      slug: 'facial-skincare',
      name: 'Facial & Skincare',
      description: 'Deep hydration rituals, glass-skin facials, and brightening care.',
      image: IMG_FACIAL,
      displayOrder: 5,
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'cat_nails',
      slug: 'nail-care',
      name: 'Nail Care',
      description: 'Refined manicures, gel overlays, and restorative spa pedicures.',
      image: IMG_NAILS,
      displayOrder: 6,
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'cat_waxing',
      slug: 'waxing',
      name: 'Waxing',
      description: 'Gentle botanical wax and threading for smooth, calm skin.',
      image: '',
      displayOrder: 7,
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'cat_packages',
      slug: 'beauty-packages',
      name: 'Beauty Packages',
      description: 'Curated multi-service rituals with harmonious timing and value.',
      image: IMG_BRIDAL,
      displayOrder: 8,
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const services: ServiceItem[] = [
    {
      id: 'srv_precision_cut',
      code: 'BQ-S01',
      name: 'Signature Cut & Finish',
      categoryId: 'cat_hair_care',
      description: 'Tailored consultation, clarifying wash, precision haircut, and soft round-brush finish.',
      image: IMG_HAIR,
      pricePkr: 3500,
      durationMinutes: 60,
      isFeatured: true,
      isActive: true,
      qualifiedStaffIds: ['stf_ayesha', 'stf_zainab'],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'srv_keratin_ritual',
      code: 'BQ-S02',
      name: 'Botanical Keratin Therapy',
      categoryId: 'cat_hair_care',
      description: 'Frizz-smoothing formaldehyde-free keratin treatment restoring shine for up to 12 weeks.',
      image: IMG_HAIR,
      pricePkr: 14000,
      durationMinutes: 150,
      isFeatured: false,
      isActive: true,
      qualifiedStaffIds: ['stf_ayesha'],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'srv_protein_mask',
      code: 'BQ-S03',
      name: 'Deep Argan Hair Spa',
      categoryId: 'cat_hair_care',
      description: 'Warm steam mask, scalp massage, and bond-repair oil infusion for dry or colour-treated hair.',
      image: '',
      pricePkr: 2800,
      durationMinutes: 45,
      isFeatured: false,
      isActive: true,
      qualifiedStaffIds: ['stf_ayesha', 'stf_zainab'],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'srv_blowdry_waves',
      code: 'BQ-S04',
      name: 'Velvet Blowout & Soft Waves',
      categoryId: 'cat_hair_styling',
      description: 'Voluminous salon blowout styled with sleek brushed-out Hollywood or effortless loose waves.',
      image: IMG_HAIR,
      pricePkr: 2500,
      durationMinutes: 45,
      isFeatured: true,
      isActive: true,
      qualifiedStaffIds: ['stf_ayesha', 'stf_zainab', 'stf_hina'],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'srv_occasion_updo',
      code: 'BQ-S05',
      name: 'Event Updo & Braiding',
      categoryId: 'cat_hair_styling',
      description: 'Structured low bun, romantic chignon, or braided hairstyle designed to hold all evening.',
      image: '',
      pricePkr: 3200,
      durationMinutes: 60,
      isFeatured: false,
      isActive: true,
      qualifiedStaffIds: ['stf_ayesha', 'stf_hina'],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'srv_soft_glam',
      code: 'BQ-S06',
      name: 'Soft Glam Party Makeup',
      categoryId: 'cat_makeup',
      description: 'Skin-like luminous base, softly sculpted rose-gold eyes, wispy lashes, and satin lip.',
      image: IMG_PARTY,
      pricePkr: 6500,
      durationMinutes: 75,
      isFeatured: true,
      isActive: true,
      qualifiedStaffIds: ['stf_hina', 'stf_zainab'],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'srv_signature_party',
      code: 'BQ-S07',
      name: 'Evening Glam Makeup',
      categoryId: 'cat_makeup',
      description: 'Long-wear editorial makeup with customizable shimmer, liner artistry, and premium lash set.',
      image: IMG_PARTY,
      pricePkr: 8500,
      durationMinutes: 90,
      isFeatured: false,
      isActive: true,
      qualifiedStaffIds: ['stf_hina'],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'srv_barat_bridal',
      code: 'BQ-S08',
      name: 'Signature Barat Bridal',
      categoryId: 'cat_bridal',
      description: 'Complete luxury bridal artistry including skin prep, HD makeup, lashes, hairstyling, and dupatta setting.',
      image: IMG_BRIDAL,
      pricePkr: 45000,
      durationMinutes: 180,
      isFeatured: true,
      isActive: true,
      qualifiedStaffIds: ['stf_hina'],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'srv_walima_bridal',
      code: 'BQ-S09',
      name: 'Luminous Walima Bridal',
      categoryId: 'cat_bridal',
      description: 'Ethereal champagne-and-rose bridal finish with romantic hair styling and jewelry placement.',
      image: IMG_BRIDAL,
      pricePkr: 40000,
      durationMinutes: 165,
      isFeatured: false,
      isActive: true,
      qualifiedStaffIds: ['stf_hina'],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'srv_mehndi_glam',
      code: 'BQ-S10',
      name: 'Mehndi & Engagement Artistry',
      categoryId: 'cat_bridal',
      description: 'Radiant, joyful makeup look with floral hair pinning and long-wear setting.',
      image: '',
      pricePkr: 24000,
      durationMinutes: 120,
      isFeatured: false,
      isActive: true,
      qualifiedStaffIds: ['stf_hina', 'stf_zainab'],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'srv_hydra_facial',
      code: 'BQ-S11',
      name: 'Rose Quartz Hydra Facial',
      categoryId: 'cat_facial',
      description: 'Gentle vortex cleansing, hyaluronic hydration infusion, lymphatic gua sha, and calming mist.',
      image: IMG_FACIAL,
      pricePkr: 5500,
      durationMinutes: 60,
      isFeatured: true,
      isActive: true,
      qualifiedStaffIds: ['stf_sana', 'stf_zainab'],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'srv_express_glow',
      code: 'BQ-S12',
      name: 'Express Glow Facial',
      categoryId: 'cat_facial',
      description: 'Refining enzyme polish, soothing rose mask, and brightening serum for an immediate refresh.',
      image: IMG_FACIAL,
      pricePkr: 2200,
      durationMinutes: 40,
      isFeatured: false,
      isActive: true,
      qualifiedStaffIds: ['stf_sana', 'stf_zainab'],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'srv_vitamin_c_facial',
      code: 'BQ-S13',
      name: 'Vitamin C Brightening Ritual',
      categoryId: 'cat_facial',
      description: 'Targeted botanical brightening treatment to restore even tone, elasticity, and radiance.',
      image: '',
      pricePkr: 4200,
      durationMinutes: 55,
      isFeatured: false,
      isActive: true,
      qualifiedStaffIds: ['stf_sana'],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'srv_classic_mani',
      code: 'BQ-S14',
      name: 'Classic Luxe Manicure',
      categoryId: 'cat_nails',
      description: 'Cuticle refinement, botanical scrub, warm oil massage, and sheer blush or nude polish.',
      image: IMG_NAILS,
      pricePkr: 1800,
      durationMinutes: 40,
      isFeatured: true,
      isActive: true,
      qualifiedStaffIds: ['stf_sana', 'stf_zainab'],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'srv_gel_mani',
      code: 'BQ-S15',
      name: 'Gel Polish Manicure',
      categoryId: 'cat_nails',
      description: 'Precision manicure finished with high-gloss, chip-resistant UV-cured neutral or rose gel.',
      image: IMG_NAILS,
      pricePkr: 2600,
      durationMinutes: 50,
      isFeatured: false,
      isActive: true,
      qualifiedStaffIds: ['stf_sana'],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'srv_spa_pedi',
      code: 'BQ-S16',
      name: 'Botanical Spa Pedicure',
      categoryId: 'cat_nails',
      description: 'Aromatic warm soak, exfoliation, heel smoothing, soothing massage, and lacquer finish.',
      image: '',
      pricePkr: 2400,
      durationMinutes: 50,
      isFeatured: false,
      isActive: true,
      qualifiedStaffIds: ['stf_sana', 'stf_zainab'],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'srv_full_wax',
      code: 'BQ-S17',
      name: 'Botanical Full-Body Wax',
      categoryId: 'cat_waxing',
      description: 'Low-temperature soothing rose resin wax for sensitive skin, finished with aloe serum.',
      image: '',
      pricePkr: 4500,
      durationMinutes: 75,
      isFeatured: false,
      isActive: true,
      qualifiedStaffIds: ['stf_sana'],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'srv_event_package',
      code: 'BQ-S18',
      name: 'Evening Radiance Package',
      categoryId: 'cat_packages',
      description: 'Express Glow Facial paired with Velvet Blowout and Soft Glam Party Makeup.',
      image: IMG_PARTY,
      pricePkr: 9800,
      durationMinutes: 140,
      isFeatured: false,
      isActive: true,
      qualifiedStaffIds: ['stf_zainab', 'stf_hina'],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'srv_selfcare_combo',
      code: 'BQ-S19',
      name: 'Weekend Refresh Combo',
      categoryId: 'cat_packages',
      description: 'Express Glow Facial, Deep Argan Hair Spa, and Classic Luxe Manicure in one calm visit.',
      image: IMG_FACIAL,
      pricePkr: 5900,
      durationMinutes: 110,
      isFeatured: false,
      isActive: true,
      qualifiedStaffIds: ['stf_zainab', 'stf_sana'],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const staff: StaffMember[] = [
    {
      id: 'stf_ayesha',
      code: 'BQ-ST01',
      fullName: 'Ayesha Malik',
      image: '',
      designation: 'Senior Hair Director',
      phone: '+923001112201',
      email: 'ayesha@beautique.example',
      expertise: ['Hair Care', 'Hair Styling', 'Keratin Therapy'],
      serviceIds: ['srv_precision_cut', 'srv_keratin_ritual', 'srv_protein_mask', 'srv_blowdry_waves', 'srv_occasion_updo'],
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'stf_hina',
      code: 'BQ-ST02',
      fullName: 'Hina Siddiqui',
      image: '',
      designation: 'Lead Bridal & Makeup Artist',
      phone: '+923001112202',
      email: 'hina@beautique.example',
      expertise: ['Bridal Services', 'Makeup', 'Hair Styling'],
      serviceIds: ['srv_blowdry_waves', 'srv_occasion_updo', 'srv_soft_glam', 'srv_signature_party', 'srv_barat_bridal', 'srv_walima_bridal', 'srv_mehndi_glam', 'srv_event_package'],
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'stf_sana',
      code: 'BQ-ST03',
      fullName: 'Sana Raza',
      image: '',
      designation: 'Esthetician & Nail Specialist',
      phone: '+923001112203',
      email: 'sana@beautique.example',
      expertise: ['Facial & Skincare', 'Nail Care', 'Waxing'],
      serviceIds: ['srv_hydra_facial', 'srv_express_glow', 'srv_vitamin_c_facial', 'srv_classic_mani', 'srv_gel_mani', 'srv_spa_pedi', 'srv_full_wax', 'srv_selfcare_combo'],
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'stf_zainab',
      code: 'BQ-ST04',
      fullName: 'Zainab Tariq',
      image: '',
      designation: 'All-Round Beauty Specialist',
      phone: '+923001112204',
      email: 'zainab@beautique.example',
      expertise: ['Hair Care', 'Hair Styling', 'Makeup', 'Facial & Skincare', 'Nail Care'],
      serviceIds: [
        'srv_precision_cut',
        'srv_protein_mask',
        'srv_blowdry_waves',
        'srv_soft_glam',
        'srv_mehndi_glam',
        'srv_hydra_facial',
        'srv_express_glow',
        'srv_classic_mani',
        'srv_spa_pedi',
        'srv_event_package',
        'srv_selfcare_combo',
      ],
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  // Sync service.qualifiedStaffIds cleanly from staff.serviceIds
  for (const srv of services) {
    srv.qualifiedStaffIds = staff.filter((s) => s.serviceIds.includes(srv.id)).map((s) => s.id);
  }

  const staffSchedules: StaffSchedule[] = [];
  for (const s of staff) {
    for (let d = 0; d <= 6; d++) {
      const dayOfWeek = d as 0 | 1 | 2 | 3 | 4 | 5 | 6;
      const bh = businessHours[dayOfWeek];
      // Make Ayesha off on Mondays to showcase staff-specific scheduling
      const isOff = !bh.isOpen || (s.id === 'stf_ayesha' && dayOfWeek === 1);
      staffSchedules.push({
        id: `sch_${s.id}_${dayOfWeek}`,
        staffId: s.id,
        dayOfWeek,
        isWorkingDay: !isOff,
        startTime: bh.openTime,
        endTime: bh.closeTime,
      });
    }
  }

  const staffBreaks: StaffBreak[] = [
    { id: 'brk_ayesha_lunch', staffId: 'stf_ayesha', label: 'Lunch Break', startTime: '14:00', endTime: '14:45' },
    { id: 'brk_hina_lunch', staffId: 'stf_hina', label: 'Lunch Break', startTime: '13:30', endTime: '14:15' },
    { id: 'brk_sana_lunch', staffId: 'stf_sana', label: 'Lunch Break', startTime: '14:30', endTime: '15:15' },
    { id: 'brk_zainab_lunch', staffId: 'stf_zainab', label: 'Lunch Break', startTime: '13:00', endTime: '13:45' },
  ];

  const staffLeaves: StaffLeave[] = [
    {
      id: 'lv_demo_1',
      staffId: 'stf_sana',
      date: addDaysToDateStr(today, 5),
      isFullDay: false,
      startTime: '16:00',
      endTime: '20:00',
      reason: 'Skincare workshop (demo record)',
      createdAt: nowIso,
    },
  ];

  const customers: Customer[] = [
    {
      id: 'cust_demo_1',
      customerCode: 'BQ-C1001',
      fullName: 'Maham Ahmed',
      normalizedName: 'maham ahmed',
      phone: '+923001234561',
      email: 'maham.demo@example.com',
      preferences: 'Prefers warm rose-gold tones and fragrance-free facial serums.',
      preferredTiming: 'Late afternoon',
      tags: ['Demo', 'Bridal Inquiry'],
      isArchived: false,
      createdAt: addDaysToDateStr(today, -65) + 'T10:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: 'cust_demo_2',
      customerCode: 'BQ-C1002',
      fullName: 'Fatima Noor',
      normalizedName: 'fatima noor',
      phone: '+923211234562',
      email: 'fatima.demo@example.com',
      preferences: 'Sensitive skin; avoid heavy fragrance masks.',
      preferredTiming: 'Weekday mornings',
      tags: ['Demo', 'Regular'],
      isArchived: false,
      createdAt: addDaysToDateStr(today, -48) + 'T09:30:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: 'cust_demo_3',
      customerCode: 'BQ-C1003',
      fullName: 'Amna Shahzad',
      normalizedName: 'amna shahzad',
      phone: '+923331234563',
      preferences: 'Likes sleek blowouts and neutral nail shades.',
      preferredTiming: 'Weekends',
      tags: ['Demo'],
      isArchived: false,
      createdAt: addDaysToDateStr(today, -32) + 'T12:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: 'cust_demo_4',
      customerCode: 'BQ-C1004',
      fullName: 'Sadia Kamran',
      normalizedName: 'sadia kamran',
      phone: '+923011234564',
      preferences: 'Prefers natural dewy makeup looks.',
      preferredTiming: 'Afternoon',
      tags: ['Demo'],
      isArchived: false,
      createdAt: addDaysToDateStr(today, -18) + 'T11:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: 'cust_demo_5',
      customerCode: 'BQ-C1005',
      fullName: 'Areeba Bilal',
      normalizedName: 'areeba bilal',
      phone: '+923451234565',
      email: 'areeba.demo@example.com',
      tags: ['Demo'],
      isArchived: false,
      createdAt: addDaysToDateStr(today, -105) + 'T08:00:00.000Z',
      updatedAt: nowIso,
    },
  ];

  const customerNotes: CustomerNote[] = [
    {
      id: 'note_demo_1',
      customerId: 'cust_demo_1',
      content: 'Demo note: Interested in scheduling a bridal consultation next month.',
      authorEmail: 'setup@beautique.example',
      createdAt: addDaysToDateStr(today, -10) + 'T12:00:00.000Z',
    },
    {
      id: 'note_demo_2',
      customerId: 'cust_demo_2',
      content: 'Demo note: Responds best to calming rose quartz hydra facials.',
      authorEmail: 'setup@beautique.example',
      createdAt: addDaysToDateStr(today, -7) + 'T14:00:00.000Z',
    },
  ];

  const serviceById = new Map(services.map((s) => [s.id, s]));
  const catById = new Map(categories.map((c) => [c.id, c]));
  const staffById = new Map(staff.map((s) => [s.id, s]));
  const custById = new Map(customers.map((c) => [c.id, c]));

  const mkAppt = (
    id: string,
    reference: string,
    customerId: string,
    staffId: string,
    serviceIds: string[],
    dateKarachi: string,
    startTimeKarachi: string,
    status: Appointment['status'],
    source: 'customer' | 'admin' = 'customer',
    specialRequests?: string
  ): Appointment => {
    const cust = custById.get(customerId)!;
    const stf = staffById.get(staffId)!;
    const snapshots = serviceIds.map((sid) => {
      const s = serviceById.get(sid)!;
      const c = catById.get(s.categoryId);
      return {
        serviceId: s.id,
        serviceName: s.name,
        categoryName: c?.name || 'Service',
        pricePkr: s.pricePkr,
        durationMinutes: s.durationMinutes,
      };
    });
    const totalPricePkr = snapshots.reduce((sum, x) => sum + x.pricePkr, 0);
    const totalDurationMinutes = snapshots.reduce((sum, x) => sum + x.durationMinutes, 0);
    const bufferMinutes = 15;
    const startUtc = karachiToUtcIso(dateKarachi, startTimeKarachi);
    const endTimeKarachi = minutesToTimeStr(timeStrToMinutes(startTimeKarachi) + totalDurationMinutes);
    const endUtc = new Date(new Date(startUtc).getTime() + totalDurationMinutes * 60000).toISOString();
    const bufferedEndUtc = new Date(new Date(startUtc).getTime() + (totalDurationMinutes + bufferMinutes) * 60000).toISOString();

    return {
      id,
      reference,
      customerId,
      customerNameSnapshot: cust.fullName,
      customerPhoneSnapshot: cust.phone,
      customerEmailSnapshot: cust.email,
      staffId,
      staffNameSnapshot: stf.fullName,
      services: snapshots,
      totalPricePkr,
      totalDurationMinutes,
      bufferMinutes,
      startUtc,
      endUtc,
      bufferedEndUtc,
      dateKarachi,
      startTimeKarachi,
      endTimeKarachi,
      specialRequests,
      agreedToPolicies: true,
      status,
      source,
      createdAt: startUtc,
      updatedAt: nowIso,
    };
  };

  // Pick safe non-Sunday dates for today's & nearby appointments
  const pickOpenDay = (offset: number): string => {
    let d = addDaysToDateStr(today, offset);
    const dt = new Date(`${d}T12:00:00Z`);
    if (dt.getUTCDay() === 0) {
      d = addDaysToDateStr(d, offset >= 0 ? 1 : -1);
    }
    return d;
  };

  const appointments: Appointment[] = [
    // Historical completed appointments for real analytics charts (demo records)
    mkAppt('apt_d1', 'BQ-DM8K2P1A', 'cust_demo_1', 'stf_hina', ['srv_soft_glam'], pickOpenDay(-42), '12:00', 'completed'),
    mkAppt('apt_d2', 'BQ-DM7R4N2B', 'cust_demo_2', 'stf_sana', ['srv_hydra_facial'], pickOpenDay(-38), '11:00', 'completed'),
    mkAppt('apt_d3', 'BQ-DM6T9M3C', 'cust_demo_1', 'stf_hina', ['srv_barat_bridal'], pickOpenDay(-28), '15:00', 'completed'),
    mkAppt('apt_d4', 'BQ-DM5W1V4D', 'cust_demo_3', 'stf_ayesha', ['srv_precision_cut', 'srv_blowdry_waves'], pickOpenDay(-21), '11:30', 'completed'),
    mkAppt('apt_d5', 'BQ-DM4Q3K5E', 'cust_demo_2', 'stf_sana', ['srv_gel_mani', 'srv_spa_pedi'], pickOpenDay(-16), '16:00', 'completed'),
    mkAppt('apt_d6', 'BQ-DM3P7H6F', 'cust_demo_4', 'stf_zainab', ['srv_express_glow', 'srv_blowdry_waves'], pickOpenDay(-12), '15:00', 'completed'),
    mkAppt('apt_d7', 'BQ-DM2N8J7G', 'cust_demo_5', 'stf_sana', ['srv_classic_mani'], pickOpenDay(-95), '12:00', 'no_show'),
    mkAppt('apt_d8', 'BQ-DM1M6L8H', 'cust_demo_3', 'stf_zainab', ['srv_soft_glam'], pickOpenDay(-7), '17:00', 'cancelled'),
    mkAppt('apt_d9', 'BQ-DM9Z5C9J', 'cust_demo_1', 'stf_sana', ['srv_hydra_facial', 'srv_classic_mani'], pickOpenDay(-4), '11:00', 'completed'),
    mkAppt('apt_d10', 'BQ-DM8X4B1K', 'cust_demo_2', 'stf_sana', ['srv_vitamin_c_facial'], pickOpenDay(-2), '12:30', 'completed'),
    mkAppt('apt_d11', 'BQ-DM7V3A2L', 'cust_demo_4', 'stf_hina', ['srv_signature_party'], pickOpenDay(-1), '16:00', 'completed'),
    // Upcoming / today appointments
    mkAppt('apt_d12', 'BQ-DM6C2F3M', 'cust_demo_1', 'stf_zainab', ['srv_precision_cut'], pickOpenDay(0), '11:00', 'confirmed', 'customer', 'Light layering around the face'),
    mkAppt('apt_d13', 'BQ-DM5B9D4N', 'cust_demo_3', 'stf_hina', ['srv_soft_glam'], pickOpenDay(0), '15:30', 'pending', 'customer'),
    mkAppt('apt_d14', 'BQ-DM4A8G5P', 'cust_demo_2', 'stf_sana', ['srv_hydra_facial'], pickOpenDay(1), '11:30', 'confirmed', 'admin'),
    mkAppt('apt_d15', 'BQ-DM3H7E6Q', 'cust_demo_4', 'stf_zainab', ['srv_selfcare_combo'], pickOpenDay(2), '14:30', 'confirmed', 'customer'),
  ];

  const appointmentStatusHistory: AppointmentStatusHistory[] = appointments.map((apt) => ({
    id: `hst_${apt.id}_1`,
    appointmentId: apt.id,
    fromStatus: null,
    toStatus: apt.status,
    reason: 'Demonstration seed record',
    changedBy: 'system',
    changedAt: apt.createdAt,
  }));

  const resourceReservations: ResourceReservation[] = [];
  for (const apt of appointments) {
    if (apt.status === 'pending' || apt.status === 'confirmed' || apt.status === 'in_progress') {
      resourceReservations.push(
        ...buildReservationBuckets(apt.staffId, apt.id, apt.startUtc, apt.bufferedEndUtc, apt.createdAt)
      );
    }
  }

  const holidays: SalonHoliday[] = [
    {
      id: 'hol_demo_1',
      date: addDaysToDateStr(today, 21),
      name: 'Annual Salon Maintenance Day (Demo)',
      createdAt: nowIso,
    },
  ];

  const settings: SalonSettings = {
    id: 'default',
    salonName: 'Beautique',
    tagline: 'Your Beauty, Your Way',
    description:
      'An intimate beauty studio crafting effortless hair, luminous makeup, bridal artistry, skincare, and nail rituals in a calm, sun-lit sanctuary.',
    address: 'Plot 14-C, Lane 6, Zamzama Commercial, Clifton',
    city: 'Karachi',
    phone: '+923008880190',
    whatsapp: '+923008880190',
    email: 'hello@beautiquesalon.example',
    instagramUrl: 'https://instagram.com',
    facebookUrl: 'https://facebook.com',
    logoText: 'Beautique',
    openingTime: '10:00',
    closingTime: '21:00',
    businessHours,
    slotIntervalMinutes: 15,
    bufferMinutes: 15,
    minAdvanceNoticeMinutes: 60,
    maxAdvanceBookingDays: 60,
    autoConfirmBookings: true,
    cancellationNoticeHours: 6,
    rescheduleNoticeHours: 4,
    cancellationPolicyText:
      'Appointments may be cancelled up to 6 hours prior to the scheduled start time without restriction.',
    reschedulePolicyText:
      'Appointments may be rescheduled up to 4 hours prior to the scheduled start time based on real-time specialist availability.',
    vipMinCompletedVisits: 3,
    vipMinSpendPkr: 25000,
    inactivityDays: 90,
    currency: 'PKR',
    timezone: 'Asia/Karachi',
    dateFormat: 'DD MMM YYYY',
    faqs: [
      {
        id: 'faq_1',
        question: 'Do I need an account to book an appointment?',
        answer:
          'No. Guest booking requires only your name, Pakistani mobile number, and agreement to our booking policies. You will receive a unique booking reference to manage or reschedule your visit anytime.',
        displayOrder: 1,
      },
      {
        id: 'faq_2',
        question: 'Can I select a specific stylist during booking?',
        answer:
          'To ensure the fastest availability and seamless timing across multiple services, Beautique automatically assigns an eligible specialist qualified for every service in your booking.',
        displayOrder: 2,
      },
      {
        id: 'faq_3',
        question: 'How do cancellation and rescheduling work?',
        answer:
          'Visit My Appointments and enter your booking reference alongside your registered phone number. Changes are permitted up to the notice window listed in our booking policy.',
        displayOrder: 3,
      },
      {
        id: 'faq_4',
        question: 'Do I need to pay online when booking?',
        answer:
          'No online payment is collected on our website. Displayed totals are estimated in PKR and settled directly at the salon reception following your service.',
        displayOrder: 4,
      },
    ],
    testimonials: [], // Left empty by design until genuine verified testimonials are added via Admin Settings
    isDemoDataLoaded: true,
    updatedAt: nowIso,
  };

  const auditLogs: AuditLog[] = [
    {
      id: 'aud_seed_1',
      actor: 'system',
      action: 'DEMO_DATA_INITIALIZED',
      entityType: 'system',
      details: 'Initialized clearly marked demonstration catalog, staff schedules, and sample appointments.',
      createdAt: nowIso,
    },
  ];

  return {
    admins: [],
    categories,
    services,
    staff,
    staffSchedules,
    staffBreaks,
    staffLeaves,
    customers,
    customerNotes,
    appointments,
    appointmentStatusHistory,
    resourceReservations,
    holidays,
    settings,
    auditLogs,
    loginAttempts: [],
  };
}
