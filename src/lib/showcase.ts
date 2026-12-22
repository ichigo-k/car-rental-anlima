// ANLIMA's own site photography for decorative panels in the account area.
// These ship with the site, so they always load. Real fleet photos are used
// only where a specific car is named (reservations), never as decoration.
export type BrandPhoto = { src: string; position: string };

export const BRAND_PHOTOS = {
  sunset: {
    src: "/images/figma/cars-imgEnhanceThisImage2K20261006134800Photoroom1.png",
    position: "78% 60%",
  },
  coast: {
    src: "/images/figma/home-imgEnhanceThisImage2K20261006134800Photoroom1.png",
    position: "74% 62%",
  },
  skyline: {
    src: "/images/figma/contact-RedSedanAgainstAGoldenSkyline1.png",
    position: "74% 62%",
  },
} satisfies Record<string, BrandPhoto>;
