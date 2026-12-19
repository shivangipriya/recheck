/* Recheck - packets, policy table, field definitions.
   Every vendor, person, document line, amount and policy minimum here is
   invented. Nothing in this file describes a real organisation. */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RECHECK_DATA = factory();
})(typeof self !== 'undefined' ? self : this, function () {

  /* The versioned policy table. Every threshold the checks use comes from
     here, and run_checks returns the reference with the result. */
  var POLICY = {
    id: 'VR-04',
    version: '3.2',
    as_of: '2027-01-12',
    review_date: '2027-01-12',
    cert_horizon_days: 45,
    screening_window_days: 180,
    minimums: {
      pl_limit_each_occurrence: { amount: 5000000, currency: 'GBP', ref: 'Vendor risk policy VR-04 v3.2, clause 6.2 (illustrative)' },
      'HF-0005:pl_limit_each_occurrence': { amount: 5000000, currency: 'GBP', ref: 'Vendor risk policy VR-04 v3.2, clause 6.2 (illustrative)' }
    },
    required_fields: ['legal_name', 'registration_no', 'tax_id', 'registered_address', 'bank_name', 'bank_account', 'ubo', 'insurance_expiry', 'screening_date', 'data_scope', 'subcontractors']
  };

  var PACKETS = [
    /* ---------------- 1. the walkthrough from the spec ---------------- */
    {
      id: 'EX-0001',
      vendor: 'Vendor X Limited',
      short: 'Vendor X',
      tier: 1,
      spend: 1200000,
      currency: 'AED',
      due: '2027-02-10',
      service: 'Facilities management, two sites',
      term: { start: '2027-01-01', end: '2027-12-31' },
      registry: { legal_name: 'Vendor X Limited' },
      model: 'spec',
      documents: [
        {
          doc_id: 'D1', name: 'Certificate of insurance', type: 'issuer_document', quality: 'clean text',
          pages: [
            { page: 1, lines: [
              'NORTHGATE INSURANCE PJSC',
              'CERTIFICATE OF INSURANCE',
              'Certificate number: NG-PL-2027-04418',
              'Insured: Vendor X Limited',
              'Registered address: 14 Harbour Court, Dubai',
              'Business: Facilities management services',
              'Policy number: PL-2027-8841',
              'Insurer: Northgate Insurance PJSC',
              'Broker: Meridian Risk Brokers LLC',
              'Effective date: 01 Jan 2027',
              'Expiry date: 31 Dec 2027',
              'Period of insurance 01 Jan 2027 to 31 Dec 2027',
              'Public Liability Section',
              'Public Liability Each occurrence GBP 2,000,000',
              'Public Liability Aggregate (annual) GBP 5,000,000',
              'Excess: GBP 2,500 each occurrence'
            ] },
            { page: 2, lines: [
              'CONDITIONS',
              'This certificate is a summary of cover.',
              'The policy wording prevails over this certificate.',
              'Cover applies worldwide excluding the United States and Canada.',
              'Work at height above 10 metres is excluded unless endorsed.',
              'Issued 04 Dec 2026'
            ] }
          ]
        },
        {
          doc_id: 'D2', name: 'Broker cover letter', type: 'vendor_correspondence', quality: 'clean text',
          pages: [
            { page: 1, lines: [
              'Meridian Risk Brokers LLC',
              '8th Floor, Index Tower, Dubai',
              '4 December 2026',
              'To: Vendor X Limited',
              'Re: Public liability renewal 2027',
              'Limits are unchanged from last year.',
              'The certificate follows separately.',
              'Regards,'
            ] }
          ]
        }
      ],
      fields: [
        {
          field_id: 'pl_limit_each_occurrence', doc_labels: ['public liability'],
          label: 'Public liability, each occurrence',
          definition: 'public liability limit of indemnity, each occurrence, in the policy currency.',
          basis: 'each_occurrence',
          value_type: 'money',
          unit: 'GBP',
          submitted: '5000000',
          prior: { value: '5000000', unit: 'GBP', basis: 'each_occurrence', approved: '2026-01-14', record_id: 'AR-2026-0041' },
          required: true
        }
      ]
    },

    /* ---------------- 2. bank change against a vendor email ---------------- */
    {
      id: 'NL-0002',
      vendor: 'Northline Cloud Services FZ-LLC',
      short: 'Northline',
      tier: 1,
      spend: 780000,
      currency: 'AED',
      due: '2027-02-15',
      service: 'Hosted case management platform',
      term: { start: '2027-02-01', end: '2028-01-31' },
      registry: { legal_name: 'Northline Cloud Services FZ-LLC' },
      model: null,
      documents: [
        { doc_id: 'D1', name: 'Trade licence (DMCC)', type: 'issuer_document', quality: 'clean text', pages: [{ page: 1, lines: [
          'Licence number: DMCC-774109',
          'Company name: Northline Cloud Services FZ-LLC',
          'Address: Unit 2904, JBC4, Jumeirah Lakes Towers, Dubai',
          'Licence expiry: 2027-09-30'
        ] }] },
        { doc_id: 'D2', name: 'Public liability certificate (Sukoon)', type: 'issuer_document', quality: 'clean text', pages: [{ page: 1, lines: [
          'Policy holder: Northline Cloud Services FZ-LLC',
          'Public liability expires: 2027-03-31',
          'Limit of indemnity: AED 5,000,000',
          'Policy number: PL-2026-77120'
        ] }] },
        { doc_id: 'D3', name: 'ISO/IEC 27001 certificate (BSI)', type: 'issuer_document', quality: 'clean text', pages: [{ page: 1, lines: [
          'Certificate holder: Northline Cloud Services FZ-LLC',
          'ISO 27001 expires: 2027-10-15',
          'Scope: Hosted case management platform'
        ] }] },
        { doc_id: 'D4', name: 'Tax registration certificate (FTA)', type: 'issuer_document', quality: 'clean text', pages: [{ page: 1, lines: [
          'Tax registration number: 100448812300003',
          'Registered name: Northline Cloud Services FZ-LLC'
        ] }] },
        { doc_id: 'D5', name: 'Bank letter (Emirates Islamic)', type: 'issuer_document', quality: 'clean text', pages: [{ page: 1, lines: [
          'Account holder: Northline Cloud Services FZ-LLC',
          'Bank name: Emirates Islamic',
          'Account number: 4455667788990',
          'Issued: 2026-01-27'
        ] }] },
        { doc_id: 'D6', name: 'Email from vendor finance manager', type: 'vendor_correspondence', quality: 'clean text', pages: [{ page: 1, lines: [
          'From: finance@northline-cloud.example',
          'Subject: Updated bank details',
          'Please update our bank details to Mashreq, account 0099887766554, with effect from February.',
          'Our account number has changed.'
        ] }] },
        { doc_id: 'D7', name: 'Screening report (RefCheck)', type: 'issuer_document', quality: 'clean text', pages: [{ page: 1, lines: [
          'Screening completed: 2026-08-02',
          'Subjects screened: Northline Cloud Services FZ-LLC; Nordhavn Holding AS',
          'Result: No adverse matches'
        ] }] },
        { doc_id: 'D8', name: 'Vendor declaration form', type: 'vendor_signed_attachment', quality: 'clean text', pages: [{ page: 1, lines: [
          'Beneficial owner: Nordhavn Holding AS - 100%',
          'Data processed: Client case files, including contact details',
          'Subcontractors: Cloud hosting (AWS, Frankfurt)'
        ] }] }
      ],
      fields: [
        { field_id: 'legal_name', doc_labels: ['registered name', 'company name', 'legal name'], label: 'Legal name', definition: 'registered legal entity name as it appears on the trade licence.', basis: 'exact_text', value_type: 'entity_name', submitted: 'Northline Cloud Services FZ-LLC', prior: { value: 'Northline Cloud Services FZ-LLC', approved: '2026-02-03', record_id: 'AR-2026-0088' }, required: true },
        { field_id: 'registration_no', doc_labels: ['trade licence number', 'licence number', 'registration number'], label: 'Registration number', definition: 'trade licence number as issued by the registrar.', basis: 'exact_text', value_type: 'text', submitted: 'DMCC-774109', prior: { value: 'DMCC-774109', approved: '2026-02-03', record_id: 'AR-2026-0088' }, required: true },
        { field_id: 'tax_id', doc_labels: ['tax registration number', 'vat registration number', 'trn'], label: 'Tax registration number', definition: 'tax registration number as issued by the tax authority.', basis: 'exact_text', value_type: 'text', submitted: '100448812300003', prior: { value: '100448812300003', approved: '2026-02-03', record_id: 'AR-2026-0088' }, required: true },
        { field_id: 'registered_address', doc_labels: ['registered address', 'address'], label: 'Registered address', definition: 'registered address on the trade licence.', basis: 'exact_text', value_type: 'text', submitted: 'Unit 2904, JBC4, Jumeirah Lakes Towers, Dubai', prior: { value: 'Unit 2904, JBC4, Jumeirah Lakes Towers, Dubai', approved: '2026-02-03', record_id: 'AR-2026-0088' }, required: true },
        { field_id: 'bank_name', doc_labels: ['bank name'], label: 'Bank', definition: 'bank that holds the settlement account.', basis: 'exact_text', value_type: 'text', submitted: 'Mashreq', prior: { value: 'Emirates Islamic', approved: '2026-02-03', record_id: 'AR-2026-0088' }, required: true },
        { field_id: 'bank_account', doc_labels: ['account number', 'iban'], label: 'Account number', definition: 'settlement account number held at the named bank.', basis: 'exact_text', value_type: 'text', submitted: '0099887766554', prior: { value: '4455667788990', approved: '2026-02-03', record_id: 'AR-2026-0088' }, required: true },
        { field_id: 'ubo', doc_labels: ['beneficial owner', 'ultimate beneficial owner', 'ubo'], label: 'Beneficial owner', definition: 'beneficial owner stated on the signed declaration.', basis: 'exact_text', value_type: 'text', submitted: 'Nordhavn Holding AS - 100%', prior: { value: 'Nordhavn Holding AS - 100%', approved: '2026-02-03', record_id: 'AR-2026-0088' }, required: true },
        { field_id: 'insurance_expiry', doc_labels: ['public liability expires', 'certificate expires', 'policy expiry'], label: 'Public liability cover ends', definition: 'end of the public liability certificate period.', basis: 'period_end', value_type: 'date', submitted: '2027-06-30', prior: { value: '2027-03-31', approved: '2026-02-03', record_id: 'AR-2026-0088' }, required: true },
        { field_id: 'iso_expiry', doc_labels: ['iso 27001 expires', 'iso/iec 27001 expires', 'certification expires'], label: 'ISO 27001 expires', definition: 'end of the ISO/IEC 27001 certification period.', basis: 'period_end', value_type: 'date', submitted: '2027-10-15', prior: { value: '2026-10-15', approved: '2026-02-03', record_id: 'AR-2026-0088' }, required: false },
        { field_id: 'screening_date', doc_labels: ['screening completed', 'last screened', 'screening date'], label: 'Last screening', definition: 'date the screening report was completed.', basis: 'exact_text', value_type: 'date', submitted: '2026-08-02', prior: { value: '2025-08-01', approved: '2026-02-03', record_id: 'AR-2026-0088' }, required: true },
        { field_id: 'data_scope', doc_labels: ['data processed', 'data categories'], label: 'Personal data processed', definition: 'categories of personal data the vendor processes for us.', basis: 'exact_text', value_type: 'text', submitted: 'Client case files, including contact details', prior: { value: 'Client case files, including contact details', approved: '2026-02-03', record_id: 'AR-2026-0088' }, required: true },
        { field_id: 'subcontractors', doc_labels: ['subcontractors', 'sub-processors'], label: 'Subcontractors', definition: 'sub-processors named on the signed declaration.', basis: 'exact_text', value_type: 'text', submitted: 'Cloud hosting (AWS, Frankfurt)', prior: { value: 'Cloud hosting (AWS, Frankfurt)', approved: '2026-02-03', record_id: 'AR-2026-0088' }, required: true }
      ]
    },

    /* ---------------- 3. waiting on the vendor ---------------- */
    {
      id: 'CD-0003',
      vendor: 'Cedar & Co Recruitment',
      short: 'Cedar & Co',
      tier: 2,
      spend: 310000,
      currency: 'AED',
      due: '2027-03-05',
      service: 'Permanent hiring for operations roles',
      term: { start: '2027-03-01', end: '2028-02-29' },
      registry: { legal_name: 'Cedar & Co Recruitment' },
      model: null,
      documents: [
        { doc_id: 'D1', name: 'Trade licence (Dubai Economy)', type: 'issuer_document', quality: 'clean text', pages: [{ page: 1, lines: [
          'Trade licence number: 9912045',
          'Registered name: Cedar & Co Recruitment',
          'Registered address: Office 8, Al Quoz Industrial Area 3, Dubai',
          'Licence expiry: 2027-06-30'
        ] }] },
        { doc_id: 'D2', name: 'Professional indemnity certificate (Oman Insurance)', type: 'issuer_document', quality: 'clean text', pages: [{ page: 1, lines: [
          'Policy holder: Cedar & Co Recruitment',
          'Certificate expires: 2027-01-31',
          'Limit of indemnity: AED 1,000,000'
        ] }] },
        { doc_id: 'D3', name: 'Bank letter (Abu Dhabi Commercial Bank)', type: 'issuer_document', quality: 'clean text', pages: [{ page: 1, lines: [
          'Account holder: Cedar & Co Recruitment',
          'Bank name: Abu Dhabi Commercial Bank',
          'Account number: 3300445566778',
          'Issued: 2026-02-19'
        ] }] },
        { doc_id: 'D4', name: 'Screening report (RefCheck)', type: 'issuer_document', quality: 'clean text', pages: [{ page: 1, lines: [
          'Screening completed: 2026-10-11',
          'Subjects screened: Cedar & Co Recruitment; Lina Haddad',
          'Result: No adverse matches'
        ] }] },
        { doc_id: 'D5', name: 'Vendor declaration form', type: 'vendor_signed_attachment', quality: 'clean text', pages: [{ page: 1, lines: [
          'Beneficial owner: Lina Haddad - 100%',
          'Data processed: Candidate CVs and interview notes',
          'Subcontractors:'
        ] }] }
      ],
      fields: [
        { field_id: 'legal_name', doc_labels: ['registered name', 'company name', 'legal name'], label: 'Legal name', definition: 'registered legal entity name as it appears on the trade licence.', basis: 'exact_text', value_type: 'entity_name', submitted: 'Cedar & Co Recruitment', prior: { value: 'Cedar & Co Recruitment', approved: '2026-03-02', record_id: 'AR-2026-0112' }, required: true },
        { field_id: 'registration_no', doc_labels: ['trade licence number', 'licence number', 'registration number'], label: 'Registration number', definition: 'trade licence number as issued by the registrar.', basis: 'exact_text', value_type: 'text', submitted: '9912045', prior: { value: '9912045', approved: '2026-03-02', record_id: 'AR-2026-0112' }, required: true },
        { field_id: 'tax_id', doc_labels: ['tax registration number', 'vat registration number', 'trn'], label: 'Tax registration number', definition: 'tax registration number as issued by the tax authority.', basis: 'exact_text', value_type: 'text', submitted: '100987654300003', prior: { value: '100776655400003', approved: '2026-03-02', record_id: 'AR-2026-0112' }, required: true },
        { field_id: 'registered_address', doc_labels: ['registered address', 'address'], label: 'Registered address', definition: 'registered address on the trade licence.', basis: 'exact_text', value_type: 'text', submitted: 'Office 8, Al Quoz Industrial Area 3, Dubai', prior: { value: 'Office 8, Al Quoz Industrial Area 3, Dubai', approved: '2026-03-02', record_id: 'AR-2026-0112' }, required: true },
        { field_id: 'bank_name', doc_labels: ['bank name'], label: 'Bank', definition: 'bank that holds the settlement account.', basis: 'exact_text', value_type: 'text', submitted: 'Abu Dhabi Commercial Bank', prior: { value: 'Abu Dhabi Commercial Bank', approved: '2026-03-02', record_id: 'AR-2026-0112' }, required: true },
        { field_id: 'bank_account', doc_labels: ['account number', 'iban'], label: 'Account number', definition: 'settlement account number held at the named bank.', basis: 'exact_text', value_type: 'text', submitted: '3300445566778', prior: { value: '3300445566778', approved: '2026-03-02', record_id: 'AR-2026-0112' }, required: true },
        { field_id: 'ubo', doc_labels: ['beneficial owner', 'ultimate beneficial owner', 'ubo'], label: 'Beneficial owner', definition: 'beneficial owner stated on the signed declaration.', basis: 'exact_text', value_type: 'text', submitted: 'Lina Haddad - 100%', prior: { value: 'Lina Haddad - 100%', approved: '2026-03-02', record_id: 'AR-2026-0112' }, required: true },
        { field_id: 'insurance_expiry', doc_labels: ['public liability expires', 'certificate expires', 'policy expiry'], label: 'Professional indemnity ends', definition: 'end of the professional indemnity certificate period.', basis: 'period_end', value_type: 'date', submitted: '2027-01-31', prior: { value: '2027-01-31', approved: '2026-03-02', record_id: 'AR-2026-0112' }, required: true },
        { field_id: 'screening_date', doc_labels: ['screening completed', 'last screened', 'screening date'], label: 'Last screening', definition: 'date the screening report was completed.', basis: 'exact_text', value_type: 'date', submitted: '2026-10-11', prior: { value: '2025-09-30', approved: '2026-03-02', record_id: 'AR-2026-0112' }, required: true },
        { field_id: 'data_scope', doc_labels: ['data processed', 'data categories'], label: 'Personal data processed', definition: 'categories of personal data the vendor processes for us.', basis: 'exact_text', value_type: 'text', submitted: 'Candidate CVs and interview notes', prior: { value: 'Candidate CVs and interview notes', approved: '2026-03-02', record_id: 'AR-2026-0112' }, required: true },
        { field_id: 'subcontractors', doc_labels: ['subcontractors', 'sub-processors'], label: 'Subcontractors', definition: 'sub-processors named on the signed declaration.', basis: 'exact_text', value_type: 'text', submitted: '', prior: { value: 'None', approved: '2026-03-02', record_id: 'AR-2026-0112' }, required: true }
      ]
    },

    /* ---------------- 4. clean ---------------- */
    {
      id: 'AN-0004',
      vendor: 'Al Noor Facilities Management LLC',
      short: 'Al Noor',
      tier: 1,
      spend: 2400000,
      currency: 'AED',
      due: '2027-02-28',
      service: 'Cleaning and security staff at two sites',
      term: { start: '2027-02-01', end: '2028-01-31' },
      registry: { legal_name: 'Al Noor Facilities Management LLC' },
      model: null,
      documents: [
        { doc_id: 'D1', name: 'Trade licence (Dubai Economy)', type: 'issuer_document', quality: 'clean text', pages: [{ page: 1, lines: [
          'Trade licence number: 8821447',
          'Registered name: Al Noor Facilities Management LLC',
          'Registered address: Office 1102, Al Manara Tower, Business Bay, Dubai',
          'Licence expiry: 2027-08-31',
          'Activities: Building cleaning services; security guard services'
        ] }] },
        { doc_id: 'D2', name: 'Public liability certificate (Orient Insurance PJSC)', type: 'issuer_document', quality: 'clean text', pages: [{ page: 1, lines: [
          'Policy holder: Al Noor Facilities Management LLC',
          'Policy number: PL-2026-88421',
          'Public liability expires: 2027-11-30',
          'Limit of indemnity: AED 10,000,000'
        ] }] },
        { doc_id: 'D3', name: 'Tax registration certificate (FTA)', type: 'issuer_document', quality: 'clean text', pages: [{ page: 1, lines: [
          'Tax registration number: 100234567800003',
          'Registered name: Al Noor Facilities Management LLC',
          'Effective from: 2021-04-01'
        ] }] },
        { doc_id: 'D4', name: 'Screening report (RefCheck)', type: 'issuer_document', quality: 'clean text', pages: [{ page: 1, lines: [
          'Screening completed: 2026-09-20',
          'Subjects screened: Al Noor Facilities Management LLC; Faisal Al Marri',
          'Result: No adverse matches'
        ] }] },
        { doc_id: 'D5', name: 'Bank letter (Emirates NBD)', type: 'issuer_document', quality: 'clean text', pages: [{ page: 1, lines: [
          'Account holder: Al Noor Facilities Management LLC',
          'Bank name: Emirates NBD',
          'Account number: 0123456789012',
          'Issued: 2026-02-11'
        ] }] },
        { doc_id: 'D6', name: 'Vendor declaration form', type: 'vendor_signed_attachment', quality: 'clean text', pages: [{ page: 1, lines: [
          'Beneficial owner: Faisal Al Marri - 100%',
          'Data processed: Staff records and visitor logs',
          'Subcontractors: None'
        ] }] }
      ],
      fields: [
        { field_id: 'legal_name', doc_labels: ['registered name', 'company name', 'legal name'], label: 'Legal name', definition: 'registered legal entity name as it appears on the trade licence.', basis: 'exact_text', value_type: 'entity_name', submitted: 'Al Noor Facilities Management LLC', prior: { value: 'Al Noor Facilities Management LLC', approved: '2026-01-14', record_id: 'AR-2026-0041' }, required: true },
        { field_id: 'registration_no', doc_labels: ['trade licence number', 'licence number', 'registration number'], label: 'Registration number', definition: 'trade licence number as issued by the registrar.', basis: 'exact_text', value_type: 'text', submitted: '8821447', prior: { value: '8821447', approved: '2026-01-14', record_id: 'AR-2026-0041' }, required: true },
        { field_id: 'tax_id', doc_labels: ['tax registration number', 'vat registration number', 'trn'], label: 'Tax registration number', definition: 'tax registration number as issued by the tax authority.', basis: 'exact_text', value_type: 'text', submitted: '100234567800003', prior: { value: '100234567800003', approved: '2026-01-14', record_id: 'AR-2026-0041' }, required: true },
        { field_id: 'registered_address', doc_labels: ['registered address', 'address'], label: 'Registered address', definition: 'registered address on the trade licence.', basis: 'exact_text', value_type: 'text', submitted: 'Office 1102, Al Manara Tower, Business Bay, Dubai', prior: { value: 'Office 604, Al Manara Tower, Business Bay, Dubai', approved: '2026-01-14', record_id: 'AR-2026-0041' }, required: true },
        { field_id: 'bank_name', doc_labels: ['bank name'], label: 'Bank', definition: 'bank that holds the settlement account.', basis: 'exact_text', value_type: 'text', submitted: 'Emirates NBD', prior: { value: 'Emirates NBD', approved: '2026-01-14', record_id: 'AR-2026-0041' }, required: true },
        { field_id: 'bank_account', doc_labels: ['account number', 'iban'], label: 'Account number', definition: 'settlement account number held at the named bank.', basis: 'exact_text', value_type: 'text', submitted: '0123456789012', prior: { value: '0123456789012', approved: '2026-01-14', record_id: 'AR-2026-0041' }, required: true },
        { field_id: 'ubo', doc_labels: ['beneficial owner', 'ultimate beneficial owner', 'ubo'], label: 'Beneficial owner', definition: 'beneficial owner stated on the signed declaration.', basis: 'exact_text', value_type: 'text', submitted: 'Faisal Al Marri - 100%', prior: { value: 'Faisal Al Marri - 100%', approved: '2026-01-14', record_id: 'AR-2026-0041' }, required: true },
        { field_id: 'insurance_expiry', doc_labels: ['public liability expires', 'certificate expires', 'policy expiry'], label: 'Public liability cover ends', definition: 'end of the public liability certificate period.', basis: 'period_end', value_type: 'date', submitted: '2027-11-30', prior: { value: '2026-11-30', approved: '2026-01-14', record_id: 'AR-2026-0041' }, required: true },
        { field_id: 'screening_date', doc_labels: ['screening completed', 'last screened', 'screening date'], label: 'Last screening', definition: 'date the screening report was completed.', basis: 'exact_text', value_type: 'date', submitted: '2026-09-20', prior: { value: '2026-03-14', approved: '2026-01-14', record_id: 'AR-2026-0041' }, required: true },
        { field_id: 'data_scope', doc_labels: ['data processed', 'data categories'], label: 'Personal data processed', definition: 'categories of personal data the vendor processes for us.', basis: 'exact_text', value_type: 'text', submitted: 'Staff records and visitor logs', prior: { value: 'Staff records and visitor logs', approved: '2026-01-14', record_id: 'AR-2026-0041' }, required: true },
        { field_id: 'subcontractors', doc_labels: ['subcontractors', 'sub-processors'], label: 'Subcontractors', definition: 'sub-processors named on the signed declaration.', basis: 'exact_text', value_type: 'text', submitted: 'None', prior: { value: 'None', approved: '2026-01-14', record_id: 'AR-2026-0041' }, required: true }
      ]
    },

    /* ---------------- 5. model raises an uncovered risk ---------------- */
    {
      id: 'HF-0005',
      vendor: 'Harbour Facilities Group LLC',
      short: 'Harbour',
      tier: 1,
      spend: 900000,
      currency: 'AED',
      due: '2027-02-22',
      service: 'Facade cleaning and window access',
      term: { start: '2027-02-01', end: '2028-01-31' },
      registry: { legal_name: 'Harbour Facilities Group LLC' },
      model: 'handwritten',
      documents: [
        { doc_id: 'D1', name: 'Certificate of insurance', type: 'issuer_document', quality: 'clean text', pages: [{ page: 1, lines: [
          'NORTHGATE INSURANCE PJSC',
          'CERTIFICATE OF INSURANCE',
          'Insured: Harbour Facilities Group LLC',
          'Policy number: PL-2027-9104',
          'Period of insurance 01 Feb 2027 to 31 Jan 2028',
          'Public Liability Each occurrence GBP 6,000,000',
          'Work at height above 10 metres is excluded unless endorsed.',
          'Endorsement 7: facade access by rope only, up to 40 metres.'
        ] }] },
        { doc_id: 'D2', name: 'Vendor declaration form', type: 'vendor_signed_attachment', quality: 'clean text', pages: [{ page: 1, lines: [
          'Beneficial owner: Nasser Khan - 100%',
          'Data processed: Staff records and site visitor logs',
          'Subcontractors: None',
          'Facade access method: mobile elevating work platforms (MEWP)'
        ] }] }
      ],
      fields: [
        {
          field_id: 'pl_limit_each_occurrence', doc_labels: ['public liability'],
          label: 'Public liability, each occurrence',
          definition: 'public liability limit of indemnity, each occurrence, in the policy currency.',
          basis: 'each_occurrence',
          value_type: 'money',
          unit: 'GBP',
          submitted: '6000000',
          prior: { value: '6000000', unit: 'GBP', basis: 'each_occurrence', approved: '2026-02-01', record_id: 'AR-2026-0219' },
          required: true
        }
      ]
    }
  ];

  return { POLICY: POLICY, PACKETS: PACKETS };
});
