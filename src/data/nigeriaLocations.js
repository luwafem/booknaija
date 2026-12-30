// src/data/nigeriaLocations.js
// Canonical Nigeria locations: 36 states + FCT, each with its major cities/towns.
// Used for business location fields, ad targeting (state-only or state+city),
// and the signup/dashboard pickers. Keep this list in sync with
// netlify/functions/_utils/nigeria-states.cjs (state names only).

export const NIGERIA_LOCATIONS = [
  { state: 'Abia', cities: ['Aba', 'Umuahia', 'Arochukwu', 'Bende', 'Ohafia', 'Isuikwuato', 'Osisioma', 'Aba North', 'Aba South', 'Ugwunagbo'] },
  { state: 'Adamawa', cities: ['Yola', 'Mubi', 'Jimeta', 'Numan', 'Ganye', 'Michika', 'Hong', 'Gombi', 'Maiha', 'Song'] },
  { state: 'Akwa Ibom', cities: ['Uyo', 'Eket', 'Ikot Ekpene', 'Oron', 'Abak', 'Itu', 'Ikot Abasi', 'Etinan', 'Mkpat Enin', 'Ini'] },
  { state: 'Anambra', cities: ['Awka', 'Onitsha', 'Nnewi', 'Ekwulobia', 'Ihiala', 'Atani', 'Obosi', 'Ogidi', 'Umunze', 'Ozubulu'] },
  { state: 'Bauchi', cities: ['Bauchi', 'Azare', 'Misau', 'Tafawa Balewa', 'Ningi', 'Dass', 'Toro', 'Katagum', 'Jama\'are', 'Alkaleri'] },
  { state: 'Bayelsa', cities: ['Yenagoa', 'Ogbia', 'Sagbama', 'Brass', 'Nembe', 'Amassoma', 'Kaiama', 'Otueke', 'Twon-Brass', 'Ekeremor'] },
  { state: 'Benue', cities: ['Makurdi', 'Gboko', 'Otukpo', 'Katsina-Ala', 'Vandeikya', 'Adikpo', 'Aliade', 'Zaki Biam', 'Oju', 'Apa'] },
  { state: 'Borno', cities: ['Maiduguri', 'Biu', 'Bama', 'Damboa', 'Gwoza', 'Monguno', 'Kukawa', 'Konduga', 'Dikwa', 'Askira'] },
  { state: 'Cross River', cities: ['Calabar', 'Ugep', 'Ikom', 'Obudu', 'Ogoja', 'Akamkpa', 'Obubra', 'Yakurr', 'Biase', 'Bekwarra'] },
  { state: 'Delta', cities: ['Asaba', 'Warri', 'Sapele', 'Ughelli', 'Agbor', 'Effurun', 'Kwale', 'Oghara', 'Ozoro', 'Koko'] },
  { state: 'Ebonyi', cities: ['Abakaliki', 'Afikpo', 'Onueke', 'Ishieke', 'Uburu', 'Ikwo', 'Ezza', 'Izzi', 'Ohaukwu', 'Ivo'] },
  { state: 'Edo', cities: ['Benin City', 'Auchi', 'Ekpoma', 'Uromi', 'Ubiaja', 'Igarra', 'Fugar', 'Sabongida-Ora', 'Abudu', 'Iguobazuwa'] },
  { state: 'Ekiti', cities: ['Ado-Ekiti', 'Ikere-Ekiti', 'Ijero-Ekiti', 'Oye-Ekiti', 'Ikole-Ekiti', 'Ise-Ekiti', 'Emure-Ekiti', 'Aramoko-Ekiti', 'Efon-Alaaye', 'Otun-Ekiti'] },
  { state: 'Enugu', cities: ['Enugu', 'Nsukka', 'Oji River', 'Awgu', 'Udi', 'Agbani', 'Nike Lake', '9th Mile', 'Amokwe', 'Obollo-Afor'] },
  { state: 'FCT', cities: ['Abuja', 'Gwagwalada', 'Kuje', 'Bwari', 'Abaji', 'Kwali', 'Gwarinpa', 'Wuse', 'Maitama', 'Lugbe', 'Karu', 'Jikwoyi'] },
  { state: 'Gombe', cities: ['Gombe', 'Kaltungo', 'Bajoga', 'Dukku', 'Billiri', 'Ashaka', 'Deba', 'Kumo', 'Funakaye', 'Nafada'] },
  { state: 'Imo', cities: ['Owerri', 'Orlu', 'Okigwe', 'Mbaise', 'Oguta', 'Nkwerre', 'Awo-Omamma', 'Ehime Mbano', 'Ideato', 'Obowo'] },
  { state: 'Jigawa', cities: ['Dutse', 'Hadejia', 'Gumel', 'Birnin Kudu', 'Kazaure', 'Ringim', 'Babura', 'Mallam Madori', 'Kafin Hausa', 'Jahun'] },
  { state: 'Kaduna', cities: ['Kaduna', 'Zaria', 'Kafanchan', 'Kachia', 'Birnin Gwari', 'Saminaka', 'Kagoro', 'Zonkwa', 'Ikara', 'Kajuru'] },
  { state: 'Kano', cities: ['Kano', 'Wudil', 'Rano', 'Gwarzo', 'Bichi', 'Dambatta', 'Kura', 'Karaye', 'Rogo', 'Sumaila'] },
  { state: 'Katsina', cities: ['Katsina', 'Funtua', 'Daura', 'Dutsin-Ma', 'Malumfashi', 'Kankia', 'Kafur', 'Bakori', 'Danja', 'Mani'] },
  { state: 'Kebbi', cities: ['Birnin Kebbi', 'Argungu', 'Yauri', 'Zuru', 'Jega', 'Kamba', 'Bagudo', 'Bunza', 'Fakai', 'Shanga'] },
  { state: 'Kogi', cities: ['Lokoja', 'Okene', 'Idah', 'Kabba', 'Ankpa', 'Ajaokuta', 'Dekina', 'Ogori', 'Isanlu', 'Koton-Karfe'] },
  { state: 'Kwara', cities: ['Ilorin', 'Offa', 'Omu-Aran', 'Jebba', 'Kaiama', 'Igbaja', 'Lafiagi', 'Patigi', 'Share', 'Afon'] },
  { state: 'Lagos', cities: ['Ikeja', 'Lagos Island', 'Lekki', 'Victoria Island', 'Ikoyi', 'Yaba', 'Surulere', 'Ikorodu', 'Badagry', 'Epe', 'Agege', 'Alimosho', 'Amuwo-Odofin', 'Apapa', 'Oshodi', 'Mushin', 'Kosofe', 'Ojo', 'Ifako-Ijaiye', 'Somolu', 'Ibeju-Lekki', 'Ajah', 'Festac', 'Maryland', 'Gbagada', 'Ogba', 'Berger', 'Ketu', 'Ojota', 'Iju'] },
  { state: 'Nasarawa', cities: ['Lafia', 'Keffi', 'Akwanga', 'Nasarawa', 'Doma', 'Wamba', 'Karu', 'Uke', 'Obi', 'Toto'] },
  { state: 'Niger', cities: ['Minna', 'Bida', 'Suleja', 'Kontagora', 'Lapai', 'Mokwa', 'Zungeru', 'Kuta', 'Agaie', 'Wushishi'] },
  { state: 'Ogun', cities: ['Abeokuta', 'Sagamu', 'Ijebu-Ode', 'Ota', 'Ilaro', 'Mowe', 'Ibafo', 'Owode', 'Isara', 'Ayetoro', 'Ago-Iwoye', 'Odogbolu'] },
  { state: 'Ondo', cities: ['Akure', 'Ondo', 'Owo', 'Ikare', 'Oka-Akoko', 'Okitipupa', 'Ile-Oluji', 'Ore', 'Idanre', 'Igbokoda', 'Akungba'] },
  { state: 'Osun', cities: ['Osogbo', 'Ile-Ife', 'Ilesa', 'Ede', 'Iwo', 'Ikirun', 'Ila-Orangun', 'Ipetumodu', 'Gbongan', 'Okuku', 'Ilobu'] },
  { state: 'Oyo', cities: ['Ibadan', 'Ogbomoso', 'Oyo', 'Iseyin', 'Saki', 'Eruwa', 'Igboho', 'Kishi', 'Ogbomoso North', 'Iyana-Offa', 'Awe', 'Lanlate'] },
  { state: 'Plateau', cities: ['Jos', 'Bukuru', 'Pankshin', 'Vom', 'Barkin Ladi', 'Shendam', 'Mangu', 'Kafanchan', 'Langtang', 'Rukuba'] },
  { state: 'Rivers', cities: ['Port Harcourt', 'Obio-Akpor', 'Bonny', 'Eleme', 'Okrika', 'Oyigbo', 'Degema', 'Ahoada', 'Omoku', 'Buguma', 'Ikwerre', 'Emohua'] },
  { state: 'Sokoto', cities: ['Sokoto', 'Wurno', 'Gwadabawa', 'Illela', 'Tambuwal', 'Bodinga', 'Yabo', 'Shagari', 'Kware', 'Goronyo'] },
  { state: 'Taraba', cities: ['Jalingo', 'Wukari', 'Bali', 'Gembu', 'Takum', 'Zing', 'Mutum Biyu', 'Serti', 'Karim Lamido', 'Lau'] },
  { state: 'Yobe', cities: ['Damaturu', 'Potiskum', 'Gashua', 'Nguru', 'Geidam', 'Bade', 'Fika', 'Nangere', 'Jakusko', 'Yusufari'] },
  { state: 'Zamfara', cities: ['Gusau', 'Kaura Namoda', 'Talata Mafara', 'Anka', 'Bakura', 'Shinkafi', 'Zurmi', 'Maru', 'Bungudu', 'Tsafe'] },
];

export const NIGERIA_STATE_NAMES = NIGERIA_LOCATIONS.map((l) => l.state);

export function getCitiesForState(state) {
  const match = NIGERIA_LOCATIONS.find((l) => l.state.toLowerCase() === String(state || '').toLowerCase());
  return match ? match.cities : [];
}

export function isKnownState(state) {
  return NIGERIA_STATE_NAMES.some((s) => s.toLowerCase() === String(state || '').toLowerCase());
}

export function canonicalState(state) {
  return NIGERIA_STATE_NAMES.find((s) => s.toLowerCase() === String(state || '').toLowerCase()) || '';
}
