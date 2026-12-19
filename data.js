/* Recheck - demo data.
   Every vendor, person, number and document below is synthetic. No real
   organisation, licence, policy or person appears in this file. */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RECHECK_DATA = factory();
})(typeof self !== 'undefined' ? self : this, function () {

  var FIELDS = [
    { key: 'legal_name', label: 'Legal name', labels: ['legal name', 'registered name', 'company name'], type: 'entity' },
    { key: 'registration_no', label: 'Registration number', labels: ['registration number', 'trade licence number', 'licence number', 'commercial registration number'], type: 'id' },
    { key: 'tax_id', label: 'Tax registration number', labels: ['tax registration number', 'trn', 'vat registration number'], type: 'id' },
    { key: 'registered_address', label: 'Registered address', labels: ['registered address', 'address'], type: 'text' },
    { key: 'bank_name', label: 'Bank', labels: ['bank name', 'bank'], type: 'text' },
    { key: 'bank_account', label: 'Account number', labels: ['account number', 'iban'], type: 'id' },
    { key: 'ubo', label: 'Beneficial owner', labels: ['beneficial owner', 'ubo', 'ultimate beneficial owner'], type: 'text' },
    { key: 'insurance_expiry', label: 'Public liability cover expires', labels: ['public liability expires', 'insurance expires', 'policy expiry', 'certificate expires'], type: 'date' },
    { key: 'iso_expiry', label: 'ISO 27001 expires', labels: ['iso 27001 expires', 'iso/iec 27001 expires', 'certification expires'], type: 'date' },
    { key: 'screening_date', label: 'Last screening', labels: ['screening completed', 'last screened', 'screening date'], type: 'date' },
    { key: 'data_scope', label: 'Personal data processed', labels: ['data processed', 'data categories', 'personal data processed'], type: 'text' },
    { key: 'subcontractors', label: 'Subcontractors', labels: ['subcontractors', 'sub-processors', 'subprocessors'], type: 'text' }
  ];

  var RULES = [
    { id: 'R01', name: 'Changed value with no document behind it', decision: 'request',
      short: 'a value with no document behind it',
      looks: 'A field differs from the record you approved last time and no attached document contains the new value.',
      does: 'Asks the vendor for the document that shows the new value.' },
    { id: 'R02', name: 'Submission contradicts an attached document', decision: 'hold',
      short: 'a document and the submission disagree',
      looks: 'A document states one value for a field and the submission states another.',
      does: 'Holds the packet. A contradiction is not a paperwork gap; someone has to find out which is true.' },
    { id: 'R03', name: 'Bank detail change', decision: 'hold',
      short: 'bank details changed',
      looks: 'The bank name or account number differs from the approved record.',
      does: 'Always holds. Requires a bank-issued document and a callback to a number already on file, never a vendor email.' },
    { id: 'R04', name: 'Ownership change', decision: 'hold',
      short: 'ownership changed',
      looks: 'The beneficial owner line differs from the approved record.',
      does: 'Always holds. A new owner means fresh screening and a human sign-off.' },
    { id: 'R05', name: 'Cover expiring inside the horizon', decision: 'request',
      short: 'cover expires soon',
      looks: 'Insurance expires within 45 days of the review date.',
      does: 'Asks for the renewal certificate before the packet can clear.' },
    { id: 'R06', name: 'Screening older than the window', decision: 'request',
      short: 'screening is out of date',
      looks: 'Last screening is more than 180 days before the review date.',
      does: 'Asks for a re-screen at the current ownership.' },
    { id: 'R07', name: 'Identifier already used by another vendor', decision: 'hold',
      short: 'an identifier already belongs to another vendor',
      looks: 'A registration or tax number in this submission also appears on another packet in the queue.',
      does: 'Holds both packets for a duplicate-record check. Two vendor records sharing an identifier is a data problem, not a document problem.' },
    { id: 'R08', name: 'Scope drift', decision: 'hold',
      short: 'scope moved outside what was approved',
      looks: 'The submission adds a category of personal data or a subprocessor the approved record did not cover.',
      does: 'Holds for a privacy review of the new scope. This is a decision about risk appetite, not evidence.' },
    { id: 'R09', name: 'Required field left blank', decision: 'request',
      short: 'a required field is blank',
      looks: 'A field the tier requires is empty in the submission.',
      does: 'Asks for the missing answer.' },
    { id: 'R10', name: 'Certificate already expired', decision: 'request',
      short: 'a certificate has expired',
      looks: 'A certificate in the packet has an expiry date before the review date.',
      does: 'Asks for a current certificate. It does not accept an expired one as cover.' }
  ];

  var POLICY = {
    reviewDate: '2027-01-12',
    certHorizonDays: 45,
    screeningWindowDays: 180,
    requiredByTier: { 1: ['legal_name', 'registration_no', 'tax_id', 'registered_address', 'bank_name', 'bank_account', 'ubo', 'insurance_expiry', 'screening_date', 'data_scope', 'subcontractors'], 2: ['legal_name', 'registration_no', 'tax_id', 'registered_address', 'bank_name', 'bank_account', 'ubo', 'insurance_expiry', 'screening_date', 'data_scope', 'subcontractors'], 3: ['legal_name', 'registration_no', 'registered_address', 'insurance_expiry'] }
  };

  var PACKETS = [
    {
      id: 'P-1041',
      short: 'Al Noor',
      vendor: 'Al Noor Facilities Management LLC',
      tier: 1,
      spend: 2400000,
      currency: 'AED',
      lastApproved: '2026-01-14',
      due: '2027-02-28',
      service: 'Cleaning and security staff at two sites',
      previous: {
        legal_name: 'Al Noor Facilities Management LLC',
        registration_no: '8821447',
        tax_id: '100234567800003',
        registered_address: 'Office 604, Al Manara Tower, Business Bay, Dubai',
        bank_name: 'Emirates NBD',
        bank_account: '0123456789012',
        ubo: 'Faisal Al Marri - 100%',
        insurance_expiry: '2026-11-30',
        iso_expiry: '',
        screening_date: '2026-03-14',
        data_scope: 'Staff records and visitor logs',
        subcontractors: 'None'
      },
      submission: {
        legal_name: 'Al Noor Facilities Management LLC',
        registration_no: '8821447',
        tax_id: '100234567800003',
        registered_address: 'Office 1102, Al Manara Tower, Business Bay, Dubai',
        bank_name: 'Emirates NBD',
        bank_account: '0123456789012',
        ubo: 'Faisal Al Marri - 100%',
        insurance_expiry: '2027-11-30',
        iso_expiry: '',
        screening_date: '2026-09-20',
        data_scope: 'Staff records and visitor logs',
        subcontractors: 'None'
      },
      documents: [
        { name: 'Trade licence (Dubai Economy)', text: 'Trade licence number: 8821447\nRegistered name: Al Noor Facilities Management LLC\nRegistered address: Office 1102, Al Manara Tower, Business Bay, Dubai\nLicence expiry: 2027-08-31\nActivities: Building cleaning services; security guard services' },
        { name: 'Public liability certificate (Orient Insurance PJSC)', text: 'Policy holder: Al Noor Facilities Management LLC\nPolicy number: PL-2026-88421\nPublic liability expires: 2027-11-30\nLimit of indemnity: AED 10,000,000' },
        { name: 'Tax registration certificate (FTA)', text: 'Tax registration number: 100234567800003\nRegistered name: Al Noor Facilities Management LLC\nEffective from: 2021-04-01' },
        { name: 'Screening report (RefCheck)', text: 'Screening completed: 2026-09-20\nSubjects screened: Al Noor Facilities Management LLC; Faisal Al Marri\nResult: No adverse matches' },
        { name: 'Bank letter (Emirates NBD)', text: 'Account holder: Al Noor Facilities Management LLC\nBank name: Emirates NBD\nAccount number: 0123456789012\nIssued: 2026-02-11' },
        { name: 'Vendor declaration form', text: 'Beneficial owner: Faisal Al Marri - 100%\nData processed: Staff records and visitor logs\nSubcontractors: None' }
      ]
    },
    {
      id: 'P-1042',
      short: 'Northline',
      vendor: 'Northline Cloud Services FZ-LLC',
      tier: 1,
      spend: 780000,
      currency: 'AED',
      lastApproved: '2026-02-03',
      due: '2027-02-15',
      service: 'Hosted case management platform',
      previous: {
        legal_name: 'Northline Cloud Services FZ-LLC',
        registration_no: 'DMCC-774109',
        tax_id: '100448812300003',
        registered_address: 'Unit 2904, JBC4, Jumeirah Lakes Towers, Dubai',
        bank_name: 'Emirates Islamic',
        bank_account: '4455667788990',
        ubo: 'Nordhavn Holding AS - 100%',
        insurance_expiry: '2027-03-31',
        iso_expiry: '2027-10-15',
        screening_date: '2026-08-02',
        data_scope: 'Client case files, including contact details',
        subcontractors: 'Cloud hosting (AWS, Frankfurt)'
      },
      submission: {
        legal_name: 'Northline Cloud Services FZ-LLC',
        registration_no: 'DMCC-774109',
        tax_id: '100448812300003',
        registered_address: 'Unit 2904, JBC4, Jumeirah Lakes Towers, Dubai',
        bank_name: 'Mashreq',
        bank_account: '0099887766554',
        ubo: 'Nordhavn Holding AS - 100%',
        insurance_expiry: '2027-06-30',
        iso_expiry: '2027-10-15',
        screening_date: '2026-08-02',
        data_scope: 'Client case files, including contact details',
        subcontractors: 'Cloud hosting (AWS, Frankfurt)'
      },
      documents: [
        { name: 'Trade licence (DMCC)', text: 'Licence number: DMCC-774109\nCompany name: Northline Cloud Services FZ-LLC\nAddress: Unit 2904, JBC4, Jumeirah Lakes Towers, Dubai\nLicence expiry: 2027-09-30' },
        { name: 'Public liability certificate (Sukoon)', text: 'Policy holder: Northline Cloud Services FZ-LLC\nPublic liability expires: 2027-03-31\nLimit of indemnity: AED 5,000,000' },
        { name: 'ISO/IEC 27001 certificate (BSI)', text: 'Certificate holder: Northline Cloud Services FZ-LLC\nISO 27001 expires: 2027-10-15\nScope: Hosted case management platform' },
        { name: 'Email from vendor finance manager', text: 'From: finance@northline-cloud.example\nSubject: Updated bank details\nPlease update our bank details to Mashreq, account 0099887766554, with effect from February. Our account number has changed.' },
        { name: 'Tax registration certificate (FTA)', text: 'Tax registration number: 100448812300003\nRegistered name: Northline Cloud Services FZ-LLC' },
        { name: 'Bank letter (Emirates Islamic)', text: 'Account holder: Northline Cloud Services FZ-LLC\nBank name: Emirates Islamic\nAccount number: 4455667788990\nIssued: 2026-01-27' },
        { name: 'Screening report (RefCheck)', text: 'Screening completed: 2026-08-02\nSubjects screened: Northline Cloud Services FZ-LLC; Nordhavn Holding AS\nResult: No adverse matches' },
        { name: 'Vendor declaration form', text: 'Beneficial owner: Nordhavn Holding AS - 100%\nData processed: Client case files, including contact details\nSubcontractors: Cloud hosting (AWS, Frankfurt)' }
      ]
    },
    {
      id: 'P-1043',
      short: 'Cedar & Co',
      vendor: 'Cedar & Co Recruitment',
      tier: 2,
      spend: 310000,
      currency: 'AED',
      lastApproved: '2026-03-02',
      due: '2027-03-05',
      service: 'Permanent hiring for operations roles',
      previous: {
        legal_name: 'Cedar & Co Recruitment',
        registration_no: '9912045',
        tax_id: '100776655400003',
        registered_address: 'Office 8, Al Quoz Industrial Area 3, Dubai',
        bank_name: 'Abu Dhabi Commercial Bank',
        bank_account: '3300445566778',
        ubo: 'Lina Haddad - 100%',
        insurance_expiry: '2027-01-31',
        iso_expiry: '',
        screening_date: '2026-10-11',
        data_scope: 'Candidate CVs and interview notes',
        subcontractors: 'None'
      },
      submission: {
        legal_name: 'Cedar & Co Recruitment',
        registration_no: '9912045',
        tax_id: '100987654300003',
        registered_address: 'Office 8, Al Quoz Industrial Area 3, Dubai',
        bank_name: 'Abu Dhabi Commercial Bank',
        bank_account: '3300445566778',
        ubo: 'Lina Haddad - 100%',
        insurance_expiry: '2027-01-31',
        iso_expiry: '',
        screening_date: '2026-10-11',
        data_scope: 'Candidate CVs and interview notes',
        subcontractors: ''
      },
      documents: [
        { name: 'Trade licence (Dubai Economy)', text: 'Trade licence number: 9912045\nRegistered name: Cedar & Co Recruitment\nRegistered address: Office 8, Al Quoz Industrial Area 3, Dubai\nLicence expiry: 2027-06-30' },
        { name: 'Professional indemnity certificate (Oman Insurance)', text: 'Policy holder: Cedar & Co Recruitment\nCertificate expires: 2027-01-31\nLimit of indemnity: AED 1,000,000' },
        { name: 'Bank letter (Abu Dhabi Commercial Bank)', text: 'Account holder: Cedar & Co Recruitment\nBank name: Abu Dhabi Commercial Bank\nAccount number: 3300445566778\nIssued: 2026-02-19' },
        { name: 'Screening report (RefCheck)', text: 'Screening completed: 2026-10-11\nSubjects screened: Cedar & Co Recruitment; Lina Haddad\nResult: No adverse matches' },
        { name: 'Vendor declaration form', text: 'Beneficial owner: Lina Haddad - 100%\nData processed: Candidate CVs and interview notes\nSubcontractors:' }
      ]
    },
    {
      id: 'P-1044',
      short: 'Vertex',
      vendor: 'Vertex Industrial Supplies LLC',
      tier: 1,
      spend: 1650000,
      currency: 'AED',
      lastApproved: '2026-01-30',
      due: '2027-02-20',
      service: 'Spare parts and maintenance consumables',
      previous: {
        legal_name: 'Vertex Industrial Supplies LLC',
        registration_no: '7733190',
        tax_id: '100332211000003',
        registered_address: 'Warehouse 14, Dubai Investments Park, Dubai',
        bank_name: 'Emirates NBD',
        bank_account: '7711223344556',
        ubo: 'Samir Haddad - 100%',
        insurance_expiry: '2027-05-31',
        iso_expiry: '2026-11-30',
        screening_date: '2025-06-11',
        data_scope: 'Contact details of our procurement staff',
        subcontractors: 'None'
      },
      submission: {
        legal_name: 'Vertex Industrial Supplies LLC',
        registration_no: '7733190',
        tax_id: '100332211000003',
        registered_address: 'Warehouse 14, Dubai Investments Park, Dubai',
        bank_name: 'Emirates NBD',
        bank_account: '7711223344556',
        ubo: 'Rami Haddad - 60%; Samir Haddad - 40%',
        insurance_expiry: '2027-05-31',
        iso_expiry: '2026-11-30',
        screening_date: '2025-06-11',
        data_scope: 'Contact details of our procurement staff',
        subcontractors: 'None'
      },
      documents: [
        { name: 'Trade licence (Dubai Economy)', text: 'Trade licence number: 7733190\nRegistered name: Vertex Industrial Supplies LLC\nRegistered address: Warehouse 14, Dubai Investments Park, Dubai\nLicence expiry: 2027-04-30' },
        { name: 'Public liability certificate (AXA Gulf)', text: 'Policy holder: Vertex Industrial Supplies LLC\nPublic liability expires: 2027-05-31\nLimit of indemnity: AED 3,000,000' },
        { name: 'ISO 27001 certificate (TUV)', text: 'Certificate holder: Vertex Industrial Supplies LLC\nISO 27001 expires: 2026-11-30\nScope: Order management system' },
        { name: 'Tax registration certificate (FTA)', text: 'Tax registration number: 100332211000003\nRegistered name: Vertex Industrial Supplies LLC' },
        { name: 'Bank letter (Emirates NBD)', text: 'Account holder: Vertex Industrial Supplies LLC\nBank name: Emirates NBD\nAccount number: 7711223344556\nIssued: 2026-01-19' },
        { name: 'Screening report (RefCheck)', text: 'Screening completed: 2025-06-11\nSubjects screened: Vertex Industrial Supplies LLC; Samir Haddad\nResult: No adverse matches' },
        { name: 'Vendor declaration form', text: 'Beneficial owner: Rami Haddad - 60%; Samir Haddad - 40%\nData processed: Contact details of our procurement staff\nSubcontractors: None' }
      ]
    },
    {
      id: 'P-1045',
      short: 'Gulf Bridge',
      vendor: 'Gulf Bridge Logistics LLC',
      tier: 2,
      spend: 520000,
      currency: 'AED',
      lastApproved: '2026-02-18',
      due: '2027-03-12',
      service: 'Regional freight and last-mile delivery',
      previous: {
        legal_name: 'Gulf Bridge Logistics LLC',
        registration_no: '6610982',
        tax_id: '100556677800003',
        registered_address: 'Plot 22, Al Quoz Industrial Area 1, Dubai',
        bank_name: 'Mashreq',
        bank_account: '2200110033445',
        ubo: 'Omar Sultan - 100%',
        insurance_expiry: '2027-08-31',
        iso_expiry: '',
        screening_date: '2026-09-05',
        data_scope: 'Recipient names, phone numbers and delivery addresses',
        subcontractors: 'None'
      },
      submission: {
        legal_name: 'Gulf Bridge Logistics LLC',
        registration_no: '6610982',
        tax_id: '100234567800003',
        registered_address: 'Plot 22, Al Quoz Industrial Area 1, Dubai',
        bank_name: 'Mashreq',
        bank_account: '2200110033445',
        ubo: 'Omar Sultan - 100%',
        insurance_expiry: '2027-08-31',
        iso_expiry: '',
        screening_date: '2026-09-05',
        data_scope: 'Recipient names, phone numbers and delivery addresses; payment references',
        subcontractors: 'Helio Processing Ltd (Dublin) - address cleaning'
      },
      documents: [
        { name: 'Trade licence (Dubai Economy)', text: 'Trade licence number: 6610982\nRegistered name: Gulf Bridge Logistics LLC\nRegistered address: Plot 22, Al Quoz Industrial Area 1, Dubai\nLicence expiry: 2027-07-31' },
        { name: 'Public liability certificate (Qatar Insurance)', text: 'Policy holder: Gulf Bridge Logistics LLC\nPublic liability expires: 2027-08-31\nLimit of indemnity: AED 2,500,000' },
        { name: 'Bank letter (Mashreq)', text: 'Account holder: Gulf Bridge Logistics LLC\nBank name: Mashreq\nAccount number: 2200110033445\nIssued: 2026-02-02' },
        { name: 'Screening report (RefCheck)', text: 'Screening completed: 2026-09-05\nSubjects screened: Gulf Bridge Logistics LLC; Omar Sultan\nResult: No adverse matches' },
        { name: 'Vendor declaration form', text: 'Beneficial owner: Omar Sultan - 100%\nData processed: Recipient names, phone numbers and delivery addresses; payment references\nSubcontractors: Helio Processing Ltd (Dublin) - address cleaning' }
      ]
    },
    {
      id: 'P-1046',
      short: 'Lumen',
      vendor: 'Lumen Data Analytics FZ-LLC',
      tier: 2,
      spend: 240000,
      currency: 'AED',
      lastApproved: '2026-03-11',
      due: '2027-03-20',
      service: 'Reporting on our own operational data',
      previous: {
        legal_name: 'Lumen Data Analytics FZ-LLC',
        registration_no: 'IFZA-33915',
        tax_id: '100889900100003',
        registered_address: 'Office 210, IFZA Business Park, Dubai Silicon Oasis, Dubai',
        bank_name: 'Wio Bank',
        bank_account: '5566778899001',
        ubo: 'Ana Beatriz Ferreira - 100%',
        insurance_expiry: '2027-12-31',
        iso_expiry: '2028-02-29',
        screening_date: '2026-11-02',
        data_scope: 'Aggregated operational metrics, no personal data',
        subcontractors: 'None'
      },
      submission: {
        legal_name: 'Lumen Data Analytics FZ-LLC',
        registration_no: 'IFZA-33915',
        tax_id: '100889900100003',
        registered_address: 'Office 210, IFZA Business Park, Dubai Silicon Oasis, Dubai',
        bank_name: 'Wio Bank',
        bank_account: '5566778899001',
        ubo: 'Ana Beatriz Ferreira - 100%',
        insurance_expiry: '2027-12-31',
        iso_expiry: '2028-02-29',
        screening_date: '2026-11-02',
        data_scope: 'Aggregated operational metrics, no personal data',
        subcontractors: 'None'
      },
      documents: [
        { name: 'Trade licence (IFZA)', text: 'Registration number: IFZA-33915\nCompany name: Lumen Data Analytics FZ-LLC\nAddress: Office 210, IFZA Business Park, Dubai Silicon Oasis, Dubai\nLicence expiry: 2027-11-30' },
        { name: 'Professional indemnity certificate (Beazley)', text: 'Policy holder: Lumen Data Analytics FZ-LLC\nCertificate expires: 2027-12-31\nLimit of indemnity: AED 1,500,000' },
        { name: 'ISO 27001 certificate (BSI)', text: 'Certificate holder: Lumen Data Analytics FZ-LLC\nISO 27001 expires: 2028-02-29\nScope: Analytics services' },
        { name: 'Tax registration certificate (FTA)', text: 'Tax registration number: 100889900100003\nRegistered name: Lumen Data Analytics FZ-LLC' },
        { name: 'Bank letter (Wio Bank)', text: 'Account holder: Lumen Data Analytics FZ-LLC\nBank name: Wio Bank\nAccount number: 5566778899001\nIssued: 2026-03-04' },
        { name: 'Screening report (RefCheck)', text: 'Screening completed: 2026-11-02\nSubjects screened: Lumen Data Analytics FZ-LLC; Ana Beatriz Ferreira\nResult: No adverse matches' },
        { name: 'Vendor declaration form', text: 'Beneficial owner: Ana Beatriz Ferreira - 100%\nData processed: Aggregated operational metrics, no personal data\nSubcontractors: None' }
      ]
    }
  ];

  return { FIELDS: FIELDS, RULES: RULES, POLICY: POLICY, PACKETS: PACKETS };
});
