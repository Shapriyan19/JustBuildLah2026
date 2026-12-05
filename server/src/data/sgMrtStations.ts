export interface SGMrtStation {
  code: string;
  name: string;
  line: 'NSL' | 'EWL' | 'NEL' | 'CCL' | 'DTL' | 'TEL';
  color: string;
  lat: number;
  lng: number;
}

export interface SGBusStop {
  code: string;
  name: string;
  road?: string;
  lat: number;
  lng: number;
}

// Comprehensive major Singapore MRT stations across all 6 lines
export const SG_MRT_STATIONS: SGMrtStation[] = [
  // North-South Line (Red)
  { code: 'NS1', name: 'Jurong East MRT', line: 'NSL', color: '#E11D48', lat: 1.3332, lng: 103.7422 },
  { code: 'NS2', name: 'Bukit Batok MRT', line: 'NSL', color: '#E11D48', lat: 1.3490, lng: 103.7496 },
  { code: 'NS4', name: 'Choa Chu Kang MRT', line: 'NSL', color: '#E11D48', lat: 1.3854, lng: 103.7443 },
  { code: 'NS9', name: 'Woodlands MRT', line: 'NSL', color: '#E11D48', lat: 1.4369, lng: 103.7865 },
  { code: 'NS13', name: 'Yishun MRT', line: 'NSL', color: '#E11D48', lat: 1.4295, lng: 103.8350 },
  { code: 'NS16', name: 'Ang Mo Kio MRT', line: 'NSL', color: '#E11D48', lat: 1.3700, lng: 103.8496 },
  { code: 'NS17', name: 'Bishan MRT', line: 'NSL', color: '#E11D48', lat: 1.3513, lng: 103.8491 },
  { code: 'NS19', name: 'Toa Payoh MRT', line: 'NSL', color: '#E11D48', lat: 1.3326, lng: 103.8476 },
  { code: 'NS20', name: 'Novena MRT', line: 'NSL', color: '#E11D48', lat: 1.3204, lng: 103.8438 },
  { code: 'NS21', name: 'Newton MRT', line: 'NSL', color: '#E11D48', lat: 1.3123, lng: 103.8380 },
  { code: 'NS22', name: 'Orchard MRT', line: 'NSL', color: '#E11D48', lat: 1.3040, lng: 103.8318 },
  { code: 'NS23', name: 'Somerset MRT', line: 'NSL', color: '#E11D48', lat: 1.3005, lng: 103.8390 },
  { code: 'NS24', name: 'Dhoby Ghaut MRT', line: 'NSL', color: '#E11D48', lat: 1.2989, lng: 103.8461 },
  { code: 'NS25', name: 'City Hall MRT', line: 'NSL', color: '#E11D48', lat: 1.2930, lng: 103.8520 },
  { code: 'NS26', name: 'Raffles Place MRT', line: 'NSL', color: '#E11D48', lat: 1.2839, lng: 103.8515 },
  { code: 'NS27', name: 'Marina Bay MRT', line: 'NSL', color: '#E11D48', lat: 1.2764, lng: 103.8546 },

  // East-West Line (Green)
  { code: 'EW1', name: 'Pasir Ris MRT', line: 'EWL', color: '#16A34A', lat: 1.3730, lng: 103.9493 },
  { code: 'EW2', name: 'Tampines MRT', line: 'EWL', color: '#16A34A', lat: 1.3533, lng: 103.9452 },
  { code: 'EW5', name: 'Bedok MRT', line: 'EWL', color: '#16A34A', lat: 1.3240, lng: 103.9300 },
  { code: 'EW8', name: 'Paya Lebar MRT', line: 'EWL', color: '#16A34A', lat: 1.3181, lng: 103.8931 },
  { code: 'EW10', name: 'Kallang MRT', line: 'EWL', color: '#16A34A', lat: 1.3115, lng: 103.8714 },
  { code: 'EW11', name: 'Lavender MRT', line: 'EWL', color: '#16A34A', lat: 1.3074, lng: 103.8628 },
  { code: 'EW12', name: 'Bugis MRT', line: 'EWL', color: '#16A34A', lat: 1.3005, lng: 103.8557 },
  { code: 'EW15', name: 'Tanjong Pagar MRT', line: 'EWL', color: '#16A34A', lat: 1.2765, lng: 103.8457 },
  { code: 'EW16', name: 'Outram Park MRT', line: 'EWL', color: '#16A34A', lat: 1.2802, lng: 103.8395 },
  { code: 'EW17', name: 'Tiong Bahru MRT', line: 'EWL', color: '#16A34A', lat: 1.2862, lng: 103.8271 },
  { code: 'EW19', name: 'Queenstown MRT', line: 'EWL', color: '#16A34A', lat: 1.2946, lng: 103.8060 },
  { code: 'EW21', name: 'Buona Vista MRT', line: 'EWL', color: '#16A34A', lat: 1.3072, lng: 103.7902 },
  { code: 'EW23', name: 'Clementi MRT', line: 'EWL', color: '#16A34A', lat: 1.3152, lng: 103.7652 },
  { code: 'EW27', name: 'Boon Lay MRT', line: 'EWL', color: '#16A34A', lat: 1.3386, lng: 103.7061 },
  { code: 'CG2', name: 'Changi Airport MRT', line: 'EWL', color: '#16A34A', lat: 1.3574, lng: 103.9883 },

  // North-East Line (Purple)
  { code: 'NE1', name: 'HarbourFront MRT', line: 'NEL', color: '#9333EA', lat: 1.2654, lng: 103.8220 },
  { code: 'NE4', name: 'Chinatown MRT', line: 'NEL', color: '#9333EA', lat: 1.2844, lng: 103.8438 },
  { code: 'NE5', name: 'Clarke Quay MRT', line: 'NEL', color: '#9333EA', lat: 1.2884, lng: 103.8466 },
  { code: 'NE7', name: 'Little India MRT', line: 'NEL', color: '#9333EA', lat: 1.3067, lng: 103.8492 },
  { code: 'NE12', name: 'Serangoon MRT', line: 'NEL', color: '#9333EA', lat: 1.3497, lng: 103.8736 },
  { code: 'NE14', name: 'Hougang MRT', line: 'NEL', color: '#9333EA', lat: 1.3713, lng: 103.8924 },
  { code: 'NE16', name: 'Sengkang MRT', line: 'NEL', color: '#9333EA', lat: 1.3917, lng: 103.8955 },
  { code: 'NE17', name: 'Punggol MRT', line: 'NEL', color: '#9333EA', lat: 1.4052, lng: 103.9024 },

  // Circle Line (Orange)
  { code: 'CC3', name: 'Esplanade MRT', line: 'CCL', color: '#F59E0B', lat: 1.2937, lng: 103.8551 },
  { code: 'CC4', name: 'Promenade MRT', line: 'CCL', color: '#F59E0B', lat: 1.2932, lng: 103.8609 },
  { code: 'CE1', name: 'Bayfront MRT', line: 'CCL', color: '#F59E0B', lat: 1.2819, lng: 103.8590 },
  { code: 'CC6', name: 'Stadium MRT', line: 'CCL', color: '#F59E0B', lat: 1.3028, lng: 103.8753 },
  { code: 'CC19', name: 'Botanic Gardens MRT', line: 'CCL', color: '#F59E0B', lat: 1.3221, lng: 103.8150 },
  { code: 'CC21', name: 'Holland Village MRT', line: 'CCL', color: '#F59E0B', lat: 1.3122, lng: 103.7964 },
  { code: 'CC24', name: 'Kent Ridge MRT', line: 'CCL', color: '#F59E0B', lat: 1.2935, lng: 103.7846 },

  // Downtown Line (Blue)
  { code: 'DT1', name: 'Bukit Panjang MRT', line: 'DTL', color: '#2563EB', lat: 1.3790, lng: 103.7615 },
  { code: 'DT5', name: 'Beauty World MRT', line: 'DTL', color: '#2563EB', lat: 1.3412, lng: 103.7758 },
  { code: 'DT13', name: 'Rochor MRT', line: 'DTL', color: '#2563EB', lat: 1.3038, lng: 103.8528 },
  { code: 'DT17', name: 'Downtown MRT', line: 'DTL', color: '#2563EB', lat: 1.2794, lng: 103.8528 },
  { code: 'DT26', name: 'MacPherson MRT', line: 'DTL', color: '#2563EB', lat: 1.3262, lng: 103.8893 },
  { code: 'DT35', name: 'Expo MRT', line: 'DTL', color: '#2563EB', lat: 1.3345, lng: 103.9615 },

  // Thomson-East Coast Line (Brown)
  { code: 'TE2', name: 'Woodlands TEL MRT', line: 'TEL', color: '#92400E', lat: 1.4360, lng: 103.7879 },
  { code: 'TE9', name: 'Caldecott MRT', line: 'TEL', color: '#92400E', lat: 1.3372, lng: 103.8402 },
  { code: 'TE14', name: 'Orchard TEL MRT', line: 'TEL', color: '#92400E', lat: 1.3030, lng: 103.8313 },
  { code: 'TE15', name: 'Great World MRT', line: 'TEL', color: '#92400E', lat: 1.2939, lng: 103.8337 },
  { code: 'TE18', name: 'Maxwell MRT', line: 'TEL', color: '#92400E', lat: 1.2805, lng: 103.8439 },
  { code: 'TE22', name: 'Gardens by the Bay MRT', line: 'TEL', color: '#92400E', lat: 1.2785, lng: 103.8675 },
  { code: 'TE26', name: 'Marine Parade MRT', line: 'TEL', color: '#92400E', lat: 1.3026, lng: 103.9050 },
];

// Curated key Singapore bus stops for instant offline fallback (supplemented live via Overpass OSM API)
export const FALLBACK_SG_BUS_STOPS: SGBusStop[] = [
  { code: '03509', name: 'Marina Bay Sands Theatre', road: 'Bayfront Ave', lat: 1.2845, lng: 103.8598 },
  { code: '03511', name: 'Marina Bay Sands Hotel', road: 'Bayfront Ave', lat: 1.2830, lng: 103.8612 },
  { code: '01113', name: 'Bugis Junction', road: 'Victoria St', lat: 1.2996, lng: 103.8559 },
  { code: '01112', name: 'Opp Bugis Junction', road: 'Victoria St', lat: 1.2999, lng: 103.8552 },
  { code: '09048', name: 'Orchard Stn / Tang Plaza', road: 'Orchard Rd', lat: 1.3046, lng: 103.8328 },
  { code: '09022', name: 'ION Orchard / Lucky Plaza', road: 'Orchard Rd', lat: 1.3042, lng: 103.8338 },
  { code: '14141', name: 'VivoCity', road: 'Telok Blangah Rd', lat: 1.2651, lng: 103.8229 },
  { code: '14119', name: 'HarbourFront Stn Exit A', road: 'Telok Blangah Rd', lat: 1.2656, lng: 103.8211 },
  { code: '95109', name: 'Changi Airport Terminal 1 / Jewel', road: 'Airport Blvd', lat: 1.3612, lng: 103.9901 },
  { code: '19059', name: 'NUS University Town', road: 'College Ave West', lat: 1.3042, lng: 103.7735 },
  { code: '75009', name: 'Tampines Bus Interchange', road: 'Tampines Central 1', lat: 1.3541, lng: 103.9434 },
  { code: '28009', name: 'Jurong East Bus Interchange', road: 'Jurong Gateway Rd', lat: 1.3338, lng: 103.7429 },
  { code: '46009', name: 'Woodlands Integrated Transport Hub', road: 'Woodlands Sq', lat: 1.4375, lng: 103.7862 },
  { code: '10169', name: 'Tiong Bahru Plaza', road: 'Tiong Bahru Rd', lat: 1.2865, lng: 103.8273 },
  { code: '84009', name: 'Bedok Bus Interchange', road: 'Bedok North Dr', lat: 1.3248, lng: 103.9296 },
];
