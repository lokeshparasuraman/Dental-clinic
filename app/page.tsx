/**
 * Main landing page composition.
 * Sections are ordered to follow the patient decision flow:
 * Hero -> Treatments -> Practice Principles -> Reviews -> FAQ -> Booking -> Contact.
 */
import Header from "./components/sections/Header";
import Hero from "./components/sections/Hero";
import Services from "./components/sections/Services";
import WhyChooseUs from "./components/sections/WhyChooseUs";
import Testimonials from "./components/sections/Testimonials";
import FAQ from "./components/sections/FAQ";
import Appointment from "./components/sections/Appointment";
import ContactAndLocation from "./components/sections/ContactAndLocation";
import Footer from "./components/sections/Footer";

export default function Home() {
  return (
    <>
      <Header />
      <main>
        <Hero />
        <Services />
        <WhyChooseUs />
        <Testimonials />
        <FAQ />
        <Appointment />
        <ContactAndLocation />
      </main>
      <Footer />
    </>
  );
}
