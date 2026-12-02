import { DM_Sans } from "next/font/google";
import { NavBar, Footer } from "../../../../modules/hotel-operating-system/hotel-landing-page";
import { GuestSignUpView } from "@/modules/hotel-operating-system/hotel-landing-page/pages/auth/GuestSignUpView";

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata = {
  title: "Create Guest Account | Hotel & Resort",
  description: "Create a guest account to book faster and manage your stays in one place.",
};

export default function GuestSignUpPage() {
  return (
    <main className={`${dmSans.className} min-h-screen bg-white flex flex-col`}>
      <NavBar />
      <div className="pt-[60px] flex-grow">
        <GuestSignUpView />
      </div>
      <Footer />
    </main>
  );
}
