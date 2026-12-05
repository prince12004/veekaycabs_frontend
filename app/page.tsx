import type { Metadata } from "next";
import { buildMetadata } from "@/lib/seo";
import JsonLd from "@/components/seo/JsonLd";
import { breadcrumbSchema, faqSchema, organizationSchema } from "@/lib/schema";
import HomeClient from "./HomeClient";

export const revalidate = 3600;

export const metadata: Metadata = {
  ...buildMetadata({
    title: "Self Drive Car on Rent in Delhi from ₹92/hr",
    description:
      "Self drive car rental in Delhi from ₹92/hr. 100+ BS6 cars, from hatchbacks and automatics to Thar and Fortuner, with delivery across Delhi NCR and the airport.",
    keywords:
      "self drive car rental delhi, self drive car on rent in delhi, car rental delhi self drive",
    path: "/",
  }),
  title: {
    absolute: "Self Drive Car on Rent in Delhi from ₹92/hr",
  },
};

const homeFaqs = [
  {
    question: "What is the price of a self drive car on rent in Delhi?",
    answer:
      "Rates start at ₹92 per hour for a Maruti Baleno or Swift, about ₹2,208 for 24 hours. SUVs start at ₹134 per hour, 7 seaters at ₹167, and the Toyota Fortuner at ₹459. Fuel is extra.",
  },
  {
    question: "Which is the cheapest self drive car rental in Delhi?",
    answer:
      "The Maruti Baleno or Swift at ₹92 per hour. For lower running costs, the Toyota Glanza CNG is ₹96 per hour.",
  },
  {
    question: "How many kilometres are included?",
    answer:
      "250 km for every 24 hours you book. Extra km is charged per km at the rate shown at booking.",
  },
  {
    question: "What documents do I need to rent a self drive car in Delhi?",
    answer:
      "A valid Indian driving licence at least one year old, an Aadhaar card and a PAN card. You must be 21 or older.",
  },
  {
    question: "Is fuel included in the self drive car rental Delhi price?",
    answer:     "No. You get a full tank and return the car with a full tank.",
  },
  {
    question: "How much is the security deposit?",
    answer:
      "From ₹5,000 for hatchbacks and compact SUVs, ₹10,000 for most 7 seaters and the Thar, and more for premium cars. It is fully refundable after the car is checked.",
  },
  {
    question: "Can I book a self drive car for a few hours?",
    answer:
      "Cars are priced by the hour, but online bookings start from 24 hours.",
  },
  {
    question: "Do you offer self drive car rental at Delhi airport?",
    answer:
      "Yes. Book ahead with your flight time, and we arrange a handover near Terminal 1 or Terminal 3, or delivery to your Aerocity hotel.",
  },
  {
    question: "Do you deliver self drive cars across Delhi NCR?",
    answer:
      "Yes. We deliver across Delhi, Noida, Gurugram, Ghaziabad, Greater Noida and Faridabad. Delivery is usually ₹1,000 to ₹2,000, shown at booking.",
  },
  {
    question: "Do you have automatic and luxury self drive cars in Delhi?",
    answer:
      "Yes. Automatics start at ₹109 per hour, and luxury options include the Toyota Fortuner, Fortuner Legender, Camry and Land Rover Defender.",
  },
  {
    question: "Can I take a self drive car outside Delhi?",
    answer:
      "Yes. Trips to Rajasthan, Uttar Pradesh, Uttarakhand, Himachal, Punjab and other states are allowed. Tell us your destination when booking.",
  },
  {
    question: "Are your cars allowed in Delhi during GRAP and the non-BS6 ban?",
    answer: "Yes. Every car in our fleet is a 2021 or newer BS6 model.",
  },
];

export default function HomePage() {
  return (
    <>
      <JsonLd
        data={[
          organizationSchema(),
          breadcrumbSchema([{ name: "Home", path: "/" }]),
          faqSchema(homeFaqs),
        ]}
      />
      <HomeClient />
    </>
  );
}
