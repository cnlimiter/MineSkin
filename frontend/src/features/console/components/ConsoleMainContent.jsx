import DashboardSection from "../sections/DashboardSection";
import WardrobeSection from "../sections/WardrobeSection";
import RolesSection from "../sections/RolesSection";
import ProfileSection from "../sections/ProfileSection";
import LibrarySection from "../sections/LibrarySection";
import UploadMaterialSection from "../sections/UploadMaterialSection";

export default function ConsoleMainContent({
  activeSection,
  dashboardProps,
  wardrobeProps,
  rolesProps,
  profileProps,
  libraryProps,
  uploadProps
}) {
  if (activeSection === "dashboard") {
    return <DashboardSection {...dashboardProps} />;
  }
  if (activeSection === "wardrobe") {
    return <WardrobeSection {...wardrobeProps} />;
  }
  if (activeSection === "roles") {
    return <RolesSection {...rolesProps} />;
  }
  if (activeSection === "profile") {
    return <ProfileSection {...profileProps} />;
  }
  if (activeSection === "library") {
    return <LibrarySection {...libraryProps} />;
  }
  return <UploadMaterialSection {...uploadProps} />;
}
