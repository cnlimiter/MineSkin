import DashboardRoundedIcon from "@mui/icons-material/DashboardRounded";
import CheckroomRoundedIcon from "@mui/icons-material/CheckroomRounded";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import BadgeRoundedIcon from "@mui/icons-material/BadgeRounded";
import StyleRoundedIcon from "@mui/icons-material/StyleRounded";

export const DRAWER_WIDTH = 248;

export const SECTION_IDS = ["dashboard", "wardrobe", "roles", "profile", "library", "upload-material"];

export const NAV_ITEMS = [
  { id: "dashboard", label: "仪表盘", iconComponent: DashboardRoundedIcon },
  { id: "wardrobe", label: "我的衣柜", iconComponent: CheckroomRoundedIcon },
  { id: "roles", label: "角色管理", iconComponent: GroupsRoundedIcon },
  { id: "profile", label: "个人资料", iconComponent: BadgeRoundedIcon },
  { id: "library", label: "皮肤库", iconComponent: StyleRoundedIcon }
];

export const WARDROBE_SORT_OPTIONS = [
  { value: "created", label: "按上传时间" },
  { value: "usage", label: "按使用次数" },
  { value: "name", label: "按名称" }
];

export const WARDROBE_VISIBILITY_OPTIONS = [
  { value: "all", label: "全部" },
  { value: "public", label: "公开" },
  { value: "private", label: "私有" }
];

export const LIBRARY_SORT_OPTIONS = [
  { value: "popular", label: "热门优先" },
  { value: "newest", label: "最新优先" },
  { value: "name", label: "名称升序" }
];

export const UPLOAD_STEPS = ["文件选择", "信息填写", "确认提交"];

export const AUTH_SOURCE_PROVIDERS = [
  { id: "github", label: "GitHub", aliases: ["github"] },
  {
    id: "microsoft",
    label: "Microsoft",
    aliases: ["microsoft", "microsoft-entra", "entra", "azuread", "azure-ad", "aad"]
  }
];
