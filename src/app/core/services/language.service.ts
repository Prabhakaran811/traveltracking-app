import { Injectable, signal } from "@angular/core";

const tamil: Record<string, string> = {
  Home: "முகப்பு",
  Trips: "பயணங்கள்",
  Fuel: "எரிபொருள்",
  Driver: "ஓட்டுநர்",
  "Assigned vehicle": "ஒதுக்கப்பட்ட வாகனம்",
  "GPS route recording": "GPS பாதை பதிவு செய்யப்படுகிறது",
  "GPS tracking starting": "GPS கண்காணிப்பு தொடங்குகிறது",
  "GPS is recorded during your trip, including while the screen is locked.":
    "திரை பூட்டப்பட்டிருந்தாலும் பயணத்தின் போது GPS பாதை பதிவு செய்யப்படும்.",
  History: "வரலாறு",
  Profile: "சுயவிவரம்",
  Connected: "இணையம் உள்ளது",
  Offline: "இணையம் இல்லை",
  Username: "பயனர் பெயர்",
  Password: "கடவுச்சொல்",
  "Show password": "கடவுச்சொல்லைக் காட்டு",
  "Hide password": "கடவுச்சொல்லை மறை",
  "Sign in": "உள்நுழைக",
  "Change password": "கடவுச்சொல்லை மாற்றவும்",
  "Current password": "தற்போதைய கடவுச்சொல்",
  "New password": "புதிய கடவுச்சொல்",
  "Confirm password": "கடவுச்சொல்லை உறுதிப்படுத்தவும்",
  "Update password": "கடவுச்சொல்லைப் புதுப்பிக்கவும்",
  "No assigned cab": "வாகனம் ஒதுக்கப்படவில்லை",
  "Trips today": "இன்றைய பயணங்கள்",
  "Today’s kilometres": "இன்றைய கிலோமீட்டர்",
  "Active trip": "நடப்புப் பயணம்",
  "Start new trip": "புதிய பயணத்தைத் தொடங்கவும்",
  "Open active trip": "நடப்புப் பயணத்தைத் திறக்கவும்",
  "Recent trips": "சமீபத்திய பயணங்கள்",
  "Start trip": "பயணத்தைத் தொடங்கவும்",
  "End trip": "பயணத்தை முடிக்கவும்",
  "Starting odometer (km)": "தொடக்க ஓடோமீட்டர் (கி.மீ.)",
  "Ending odometer (km)": "இறுதி ஓடோமீட்டர் (கி.மீ.)",
  "Select customer": "வாடிக்கையாளரைத் தேர்வுசெய்க",
  "Select customer company": "வாடிக்கையாளர் நிறுவனத்தைத் தேர்வுசெய்க",
  "Search company": "நிறுவனத்தைத் தேடுக",
  "Capture location": "இருப்பிடத்தைப் பதிவு செய்யவும்",
  "Retry location": "இருப்பிடத்தை மீண்டும் பதிவு செய்யவும்",
  "Trip type": "பயண வகை",
  Pickup: "ஏற்றுதல்",
  Drop: "இறக்குதல்",
  Other: "மற்றவை",
  "Remarks (optional)": "குறிப்புகள் (விருப்பம்)",
  "Trip saved": "பயணம் சேமிக்கப்பட்டது",
  "Confirm completion": "முடிவை உறுதிசெய்க",
  "Confirm end trip": "பயண முடிவை உறுதிசெய்க",
  "Review completion": "பயண முடிவைச் சரிபார்க்கவும்",
  "Back to dashboard": "முகப்புக்குத் திரும்புக",
  "Trip history": "பயண வரலாறு",
  Today: "இன்று",
  "This week": "இந்த வாரம்",
  "This month": "இந்த மாதம்",
  From: "தொடக்கம்",
  To: "முடிவு",
  Customer: "வாடிக்கையாளர்",
  Status: "நிலை",
  "Apply filters": "வடிகட்டுக",
  Sync: "ஒத்திசைக்கவும்",
  "Sign out": "வெளியேறு",
};
@Injectable({ providedIn: "root" })
export class LanguageService {
  readonly language = signal<"en" | "ta">(
    localStorage.getItem("vt-driver-language") === "ta" ? "ta" : "en",
  );
  constructor() {
    document.documentElement.lang = this.language();
  }
  toggle() {
    const value = this.language() === "en" ? "ta" : "en";
    this.language.set(value);
    localStorage.setItem("vt-driver-language", value);
    document.documentElement.lang = value;
  }
  text(value: string) {
    return this.language() === "ta" ? (tamil[value] ?? value) : value;
  }
}
