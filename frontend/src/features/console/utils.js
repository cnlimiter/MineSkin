import { SECTION_IDS } from "./constants";

export function parseSection(pathname) {
  const parts = pathname.split("/").filter(Boolean);
  const section = parts[1] || "";
  return SECTION_IDS.includes(section) ? section : "dashboard";
}

export function sectionPath(sectionId) {
  return `/profiles/${sectionId}`;
}

export function formatDateTime(value) {
  if (!value) {
    return "-";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }
  return date.toLocaleString();
}
