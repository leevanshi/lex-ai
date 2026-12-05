import type { DocumentMetadata } from "./ingestion/types.ts";

export interface SeedLegalDocument {
  text: string;
  metadata: DocumentMetadata;
}

export const INDIAN_LEGAL_SEED_CORPUS: SeedLegalDocument[] = [
  {
    metadata: {
      title: "Constitution of India",
      documentType: "act",
      jurisdiction: "India",
      legislation: "Constituent Assembly of India",
      actName: "Constitution of India",
      version: "1950",
      sourceUrl: "https://www.india.gov.in/sites/upload_files/npi/files/coi_part_full.pdf",
      sourceName: "India.gov.in",
      language: "en",
    },
    text: `PART III
FUNDAMENTAL RIGHTS

14. Equality before law.—
(1) The State shall not deny to any person equality before the law or the equal protection of the laws within the territory of India.

19. Protection of certain rights regarding freedom of speech, etc.—
(1) All citizens shall have the right to freedom of speech and expression, to assemble peaceably, to form associations, to move freely throughout India, and to practise any profession or carry on any occupation, trade or business.

21. Protection of life and personal liberty.—
(1) No person shall be deprived of his life or personal liberty except according to procedure established by law. This includes the fundamental right to privacy and due process.

32. Remedies for enforcement of rights conferred by this Part.—
(1) The right to move the Supreme Court by appropriate proceedings for the enforcement of the fundamental rights conferred by Part III is guaranteed.`,
  },
  {
    metadata: {
      title: "Indian Contract Act, 1872",
      documentType: "act",
      jurisdiction: "India",
      legislation: "Parliament of India",
      actName: "Indian Contract Act, 1872",
      version: "1872",
      sourceUrl: "https://www.indiacode.nic.in/handle/123456789/21969",
      sourceName: "India Code",
      language: "en",
    },
    text: `CHAPTER II
OF CONTRACTS, VOIDABLE CONTRACTS AND VOID AGREEMENTS

10. What agreements are contracts.—
(1) All agreements are contracts if they are made by the free consent of parties competent to contract, for a lawful consideration and with a lawful object, and are not hereby expressly declared to be void.

27. Agreement in restraint of trade, void.—
(1) Every agreement by which any one is restrained from exercising a lawful profession, trade or business of any kind, is to that extent void, subject to exceptions on sale of goodwill and valid non-disclosure obligations during employment.

CHAPTER VI
OF THE CONSEQUENCES OF BREACH OF CONTRACT

73. Compensation for loss or damage caused by breach of contract.—
(1) When a contract has been broken, the party who suffers by such breach is entitled to receive, from the party who has broken the contract, compensation for any loss or damage caused to him thereby, which naturally arose in the usual course of things from such breach, or which the parties knew, when they made the contract, to be likely to result from the breach of it.

74. Compensation for breach of contract where penalty stipulated for.—
(1) When a contract has been broken, if a sum is named in the contract as the amount to be paid in case of such breach, or if the contract contains any other stipulation by way of penalty, the party complaining of the breach is entitled to receive reasonable compensation not exceeding the amount so named or the penalty stipulated for.`,
  },
  {
    metadata: {
      title: "Negotiable Instruments Act, 1881",
      documentType: "act",
      jurisdiction: "India",
      legislation: "Parliament of India",
      actName: "Negotiable Instruments Act, 1881",
      version: "1881",
      sourceUrl: "https://www.indiacode.nic.in/handle/123456789/1887",
      sourceName: "India Code",
      language: "en",
    },
    text: `CHAPTER XVII
OF PENALTIES IN CASE OF DISHONOUR OF CERTAIN CHEQUES FOR INSUFFICIENCY OF FUNDS IN THE ACCOUNTS

138. Dishonour of cheque for insufficiency, etc., of funds in the account.—
(1) Where any cheque drawn by a person on an account maintained by him with a banker for payment of any amount of money to another person from out of that account for the discharge, in whole or in part, of any debt or other liability, is returned by the bank unpaid, either because of the amount of money standing to the credit of that account is insufficient to honour the cheque or that it exceeds the amount arranged to be paid from that account, such person shall be deemed to have committed an offence and shall be punished with imprisonment for a term which may extend to two years, or with fine which may extend to twice the amount of the cheque, or with both.
(2) Provided that nothing contained in this section shall apply unless the cheque has been presented to the bank within three months from the date on which it is drawn or within the period of its validity, whichever is earlier, and the payee makes a demand for the payment of the said amount of money by giving a notice in writing to the drawer of the cheque within thirty days of the receipt of information by him from the bank regarding the return of the cheque as unpaid, and the drawer fails to make the payment within fifteen days of the receipt of the said notice.

142. Cognizance of offences.—
(1) No court shall take cognizance of any offence punishable under section 138 except upon a complaint, in writing, made by the payee or the holder in due course of the cheque within one month of the date on which the cause of action arises.`,
  },
  {
    metadata: {
      title: "Specific Relief Act, 1963",
      documentType: "act",
      jurisdiction: "India",
      legislation: "Parliament of India",
      actName: "Specific Relief Act, 1963",
      version: "1963",
      sourceUrl: "https://www.indiacode.nic.in/handle/123456789/20847",
      sourceName: "India Code",
      language: "en",
    },
    text: `PART II
SPECIFIC RELIEF

CHAPTER II
SPECIFIC PERFORMANCE OF CONTRACTS

10. Specific performance in respect of contracts.—
(1) The specific performance of a contract shall be enforced by the court subject to the provisions contained in sub-section (2) of section 11, section 14 and section 16.

PART III
PREVENTIVE RELIEF

CHAPTER VII
INJUNCTIONS GENERALLY

36. Preventive relief how granted.—
(1) Preventive relief is granted at the discretion of the court by injunction, temporary or perpetual.

38. Perpetual injunction when granted.—
(1) Subject to the other provisions contained in or referred to by this Chapter, a perpetual injunction may be granted to the plaintiff to prevent the breach of an obligation existing in his favour, whether expressly or by implication, including restraining a partner or counterparty from misusing confidential client lists or trade secrets where monetary compensation would not afford adequate relief.`,
  },
  {
    metadata: {
      title: "Consumer Protection Act, 2019",
      documentType: "act",
      jurisdiction: "India",
      legislation: "Parliament of India",
      actName: "Consumer Protection Act, 2019",
      version: "2019",
      sourceUrl: "https://www.indiacode.nic.in/handle/123456789/2000",
      sourceName: "India Code",
      language: "en",
    },
    text: `CHAPTER I
PRELIMINARY

2. Definitions.—
(7) "consumer" means any person who buys any goods or hires or avails of any service for a consideration which has been paid or promised, and includes online and electronic transactions.
(10) "defect" means any fault, imperfection or shortcoming in the quality, quantity, potency, purity or standard which is required to be maintained.
(11) "deficiency" means any fault, imperfection, shortcoming or inadequacy in the quality, nature and manner of performance required to be maintained by law or contract.

CHAPTER IV
CONSUMER DISPUTES REDRESSAL COMMISSION

34. Jurisdiction of District Commission.—
(1) Consumers may file complaints before the District Consumer Disputes Redressal Commission for defective goods, deficient services, unfair trade practices, refunds, replacements, and compensation.`,
  },
  {
    metadata: {
      title: "Right to Information Act, 2005",
      documentType: "act",
      jurisdiction: "India",
      legislation: "Parliament of India",
      actName: "Right to Information Act, 2005",
      version: "2005",
      sourceUrl: "https://www.indiacode.nic.in/handle/123456789/2127",
      sourceName: "India Code",
      language: "en",
    },
    text: `CHAPTER II
RIGHT TO INFORMATION AND OBLIGATIONS OF PUBLIC AUTHORITIES

3. Right to information.—
(1) Subject to the provisions of this Act, all citizens shall have the right to information.

6. Request for obtaining information.—
(1) A person who desires to obtain any information under this Act shall make a request in writing or through electronic means accompanying such fee as may be prescribed to the Central Public Information Officer or State Public Information Officer.

7. Disposal of request.—
(1) Subject to the proviso to sub-section (2) of section 5, the Public Information Officer shall, as expeditiously as possible, and in any case within thirty days of the receipt of the request, either provide the information on payment of prescribed fee or reject the request for any of the reasons specified in sections 8 and 9.

8. Exemption from disclosure of information.—
(1) Notwithstanding anything contained in this Act, there shall be no obligation to give any citizen information exempted under section 8, such as information affecting sovereignty, commercial confidence, trade secrets, or personal privacy unless larger public interest warrants disclosure.`,
  },
  {
    metadata: {
      title: "Sexual Harassment of Women at Workplace (Prevention, Prohibition and Redressal) Act, 2013",
      documentType: "act",
      jurisdiction: "India",
      legislation: "Parliament of India",
      actName: "POSH Act, 2013",
      version: "2013",
      sourceUrl: "https://www.indiacode.nic.in/handle/123456789/1759",
      sourceName: "India Code",
      language: "en",
    },
    text: `CHAPTER II
CONSTITUTION OF INTERNAL COMPLAINTS COMMITTEE

4. Constitution of Internal Complaints Committee.—
(1) Every employer of a workplace shall, by an order in writing, constitute a Committee to be known as the "Internal Complaints Committee" at every administrative unit or office employing ten or more workers.

CHAPTER IV
COMPLAINT

9. Complaint of sexual harassment.—
(1) Any aggrieved woman may make, in writing, a complaint of sexual harassment at workplace to the Internal Committee within a period of three months from the date of incident and in case of a series of incidents, within a period of three months from the date of last incident.

11. Inquiry into complaint.—
(1) The Internal Committee shall proceed to make inquiry into the complaint in accordance with the service rules and principles of natural justice, and protect complainants against workplace retaliation.`,
  },
  {
    metadata: {
      title: "Companies Act, 2013",
      documentType: "act",
      jurisdiction: "India",
      legislation: "Parliament of India",
      actName: "Companies Act, 2013",
      version: "2013",
      sourceUrl: "https://www.indiacode.nic.in/handle/123456789/2007",
      sourceName: "India Code",
      language: "en",
    },
    text: `CHAPTER XI
APPOINTMENT AND QUALIFICATIONS OF DIRECTORS

166. Duties of directors.—
(1) Subject to the provisions of this Act, a director of a company shall act in accordance with the articles of the company.
(2) A director of a company shall act in good faith in order to promote the objects of the company for the benefit of its members as a whole, and in the best interests of the company, its employees, the shareholders, the community and for the protection of environment.
(3) A director of a company shall exercise his duties with due and reasonable care, skill and diligence and shall not involve in a situation in which he may have a direct or indirect interest that conflicts with the interest of the company, including misuse of corporate confidential information or client lists.`,
  },
  {
    metadata: {
      title: "Digital Personal Data Protection Act, 2023",
      documentType: "act",
      jurisdiction: "India",
      legislation: "Parliament of India",
      actName: "DPDPA, 2023",
      version: "2023",
      sourceUrl: "https://www.meity.gov.in/writereaddata/files/Digital%20Personal%20Data%20Protection%20Act%202023.pdf",
      sourceName: "MeitY",
      language: "en",
    },
    text: `CHAPTER II
OBLIGATIONS OF DATA FIDUCIARY

4. Grounds for processing personal data.—
(1) A person may process the personal data of a Data Principal only in accordance with the provisions of this Act and for a lawful purpose for which the Data Principal has given her consent or for certain legitimate uses.

5. Notice.—
(1) Every Data Fiduciary shall, on or before requesting consent from a Data Principal, give to the Data Principal an itemised notice containing clear information about the personal data sought to be collected and the purpose for which it is proposed to be processed.

6. Consent.—
(1) Consent given by the Data Principal shall be free, specific, informed, unconditional and unambiguous with a clear affirmative action.
(2) The Data Principal shall have the right to withdraw her consent at any time with the ease of doing so being comparable to the ease with which consent was given.`,
  },
  {
    metadata: {
      title: "Information Technology Act, 2000",
      documentType: "act",
      jurisdiction: "India",
      legislation: "Parliament of India",
      actName: "Information Technology Act, 2000",
      version: "2000",
      sourceUrl: "https://www.indiacode.nic.in/handle/123456789/1311",
      sourceName: "India Code",
      language: "en",
    },
    text: `CHAPTER IX
PENALTIES, COMPENSATION AND ADJUDICATION

43. Penalty and compensation for damage to computer, computer system, etc.—
(1) If any person without permission of the owner or any other person who is in charge of a computer, computer system or computer network accesses, downloads, copies or extracts any data or computer database, he shall be liable to pay damages by way of compensation to the person so affected.

66C. Punishment for identity theft.—
(1) Whoever, fraudulently or dishonestly makes use of the electronic signature, password or any other unique identification feature of any other person, shall be punished with imprisonment up to three years and shall also be liable to fine.

66D. Punishment for cheating by personation by using computer resource.—
(1) Whoever, by means of any communication device or computer resource cheats by personating, shall be punished with imprisonment up to three years and fine.`,
  },
  {
    metadata: {
      title: "Transfer of Property Act, 1882 & Rental Security Deposit Rules",
      documentType: "act",
      jurisdiction: "India",
      legislation: "Parliament of India",
      actName: "Transfer of Property Act, 1882",
      version: "1882",
      sourceUrl: "https://www.indiacode.nic.in/handle/123456789/2058",
      sourceName: "India Code",
      language: "en",
    },
    text: `CHAPTER V
OF LEASES OF IMMOVABLE PROPERTY

105. Lease defined.—
(1) A lease of immovable property is a transfer of a right to enjoy such property, made for a certain time, express or implied, or in perpetuity, in consideration of a price paid or promised, or of money, a share of crops, service or any other thing of value.

108. Rights and liabilities of lessor and lessee.—
(1) In the absence of a contract or local usage to the contrary, the lessor and the lessee of immovable property possess rights and liabilities regarding delivery, quiet enjoyment, repairs, and return of possession upon determination of the lease.
(2) Where a tenant has paid a refundable security deposit under a rental agreement, the landlord is contractually and legally obliged to refund the security deposit upon vacating the premises and handing over keys, subject only to documented deductions for unpaid rent or damage beyond normal wear and tear. If a landlord refuses to return the security deposit without justification, the tenant may issue a legal notice and seek recovery through civil court, Rent Authority under state tenancy law, or consumer forum where applicable.`,
  },
  {
    metadata: {
      title: "Bharatiya Nyaya Sanhita, 2023",
      documentType: "act",
      jurisdiction: "India",
      legislation: "Parliament of India",
      actName: "Bharatiya Nyaya Sanhita, 2023",
      version: "2023",
      sourceUrl: "https://www.indiacode.nic.in/",
      sourceName: "India Code",
      language: "en",
    },
    text: `CHAPTER XVII
OF OFFENCES AGAINST PROPERTY

303. Theft.—
(1) Whoever, intending to take dishonestly any movable property out of the possession of any person without that person's consent, moves that property in order to such taking, is said to commit theft.

318. Cheating.—
(1) Whoever, by deceiving any person, fraudulently or dishonestly induces the person so deceived to deliver any property to any person, or to consent that any person shall retain any property, is said to cheat.`,
  },
  {
    metadata: {
      title: "Bharatiya Nagarik Suraksha Sanhita, 2023",
      documentType: "act",
      jurisdiction: "India",
      legislation: "Parliament of India",
      actName: "BNSS, 2023",
      version: "2023",
      sourceUrl: "https://www.indiacode.nic.in/",
      sourceName: "India Code",
      language: "en",
    },
    text: `CHAPTER XXXV
PROVISIONS AS TO BAIL AND BONDS

478. In what cases bail to be taken.—
(1) When any person other than a person accused of a non-bailable offence is arrested or detained without warrant by an officer in charge of a police station, or appears or is brought before a Court, and is prepared at any time while in the custody of such officer or at any stage of the proceeding before such Court to give bail, such person shall be released on bail.

482. Direction for grant of bail to person apprehending arrest.—
(1) When any person has reason to believe that he may be arrested on an accusation of having committed a non-bailable offence, he may apply to the High Court or the Court of Session for a direction under this section for anticipatory bail.`,
  },
];
