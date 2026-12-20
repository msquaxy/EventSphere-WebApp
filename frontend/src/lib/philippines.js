export const phRegions = [
  {
    name: "NCR",
    label: "National Capital Region",
    cities: ["Manila", "Quezon City", "Caloocan", "Las Piñas", "Makati", "Marikina", "Muntinlupa", "Navotas", "Parañaque", "Pasay", "Pasig", "San Juan", "Taguig", "Malabon", "Mandaluyong", "Valenzuela"],
  },
  {
    name: "Cordillera",
    label: "Cordillera Administrative Region",
    cities: ["Baguio", "Tabuk", "La Trinidad", "Banaue", "Tublay", "Itogon"],
  },
  {
    name: "Ilocos Region",
    label: "Region I",
    cities: ["Laoag", "Vigan", "Batac", "Candon", "San Fernando", "Alaminos", "Dagupan", "Bolinao"],
  },
  {
    name: "Cagayan Valley",
    label: "Region II",
    cities: ["Tuguegarao", "Ilagan", "Santiago", "Cauayan", "Bayombong", "Solana", "Roxas"],
  },
  {
    name: "Central Luzon",
    label: "Region III",
    cities: ["Angeles", "Mabalacat", "San Fernando", "Apalit", "Lubao", "Baliuag", "Malolos", "Meycauayan", "Cabanatuan", "Gapan", "San Jose", "Muñoz", "Tarlac City", "Gerona"],
  },
  {
    name: "CALABARZON",
    label: "Region IV-A",
    cities: ["Imus", "Dasmariñas", "Bacoor", "Cavite City", "Tagaytay", "Trece Martires", "General Trias", "Antipolo", "Cainta", "Taytay", "Rodriguez", "Santa Rosa", "San Pablo", "Biñan", "Calamba", "Cabuyao", "Los Baños", "Batangas City", "Lipa", "Tanauan", "Santo Tomas", "Lucena", "Tayabas"],
  },
  {
    name: "MIMAROPA",
    label: "Region IV-B",
    cities: ["Puerto Princesa", "Calapan", "Roxas", "Sablayan", "Busuanga", "Taytay", "Romblon"],
  },
  {
    name: "Bicol Region",
    label: "Region V",
    cities: ["Naga", "Iriga", "Legazpi", "Ligao", "Tabaco", "Camalig", "Sorsogon City", "Masbate City", "Daet"],
  },
  {
    name: "Western Visayas",
    label: "Region VI",
    cities: ["Iloilo City", "Oton", "Miagao", "Roxas City", "Kalibo", "Malay", "Jordan", "Bacolod", "Sagay", "Cadiz", "La Carlota", "Victorias", "San Carlos"],
  },
  {
    name: "Central Visayas",
    label: "Region VII",
    cities: ["Cebu City", "Mandaue", "Lapu-Lapu", "Talisay", "Consolacion", "Cordova", "Liloan", "Danao", "Toledo", "Carcar", "Naga", "Tagbilaran", "Panglao", "Dumaguete", "Bais", "Sibulan"],
  },
  {
    name: "Eastern Visayas",
    label: "Region VIII",
    cities: ["Tacloban", "Ormoc", "Calbayog", "Catbalogan", "Baybay", "Borongan", "Naval"],
  },
  {
    name: "Zamboanga Peninsula",
    label: "Region IX",
    cities: ["Zamboanga City", "Pagadian", "Dipolog", "Dapitan", "Isabela City", "Baliguian"],
  },
  {
    name: "Northern Mindanao",
    label: "Region X",
    cities: ["Cagayan de Oro", "Iligan", "Oroquieta", "Ozamiz", "Malaybalay", "Valencia", "Tagoloan"],
  },
  {
    name: "Davao Region",
    label: "Region XI",
    cities: ["Davao City", "Tagum", "Panabo", "Digos", "Island Garden City of Samal", "Mati", "Bunawan"],
  },
  {
    name: "SOCCSKSARGEN",
    label: "Region XII",
    cities: ["General Santos", "Koronadal", "Kidapawan", "Tacurong", "Alabel", "Malungon"],
  },
  {
    name: "Caraga",
    label: "Region XIII",
    cities: ["Butuan", "Surigao City", "Bislig", "Tandag", "Cabadbaran", "Bayugan", "Prosperidad"],
  },
  {
    name: "BARMM",
    label: "Bangsamoro Autonomous Region",
    cities: ["Cotabato City", "Marawi", "Lamitan", "Jolo", "Bongao", "Parang"],
  },
];

const normalizedName = (value) => String(value || "").trim().toLowerCase();

export const regionLabel = (region) => {
  const match = phRegions.find((entry) => normalizedName(entry.name) === normalizedName(region));
  return match ? `${match.name} · ${match.label}` : "";
};

export function citiesInRegion(region) {
  const match = phRegions.find((entry) => normalizedName(entry.name) === normalizedName(region));
  return match ? match.cities : [];
}

export function regionForCity(city) {
  const target = normalizedName(city);
  if (!target) return phRegions[0].name;
  const match = phRegions.find((entry) => entry.cities.some((name) => normalizedName(name) === target));
  return match ? match.name : phRegions[0].name;
}
