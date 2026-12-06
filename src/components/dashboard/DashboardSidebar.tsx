import {
  BarChart3,
  // Filter,
  Home,
  MapPinned,
  Users,
  LogOut,
  ShoppingBag,
} from "lucide-react";

import {
  useNavigate,
} from "react-router-dom";
import { useTranslation } from "react-i18next";


import {
  useAuth,
} from "../../context/AuthContext";

type SidebarItem = {
  label: string;
  icon: React.ReactNode;
  path: string;
};



export function DashboardSidebar() {
    const { t } = useTranslation();


    const items: SidebarItem[] = [
  {
    label: t("driver.home"),
    icon: <Home size={18} />,
    path: "/dashboard",
  },
  {
    label: t("driver.stats"),
    icon: <BarChart3 size={18} />,
    path: "/dashboard/stats",
  },
  {
    label: t("driver.liveLocation"),
    icon: <MapPinned size={18} />,
    path: "/dashboard/live-location",
  },
  {
    label: t("driver.driverDetails"),
    icon: <Users size={18} />,
    path: "/dashboard/drivers",
  },
   {
    label: t("driver.orders"),
    icon: <ShoppingBag size={18} />,
    path: "/dashboard/orders",
  },
  // {
  //   label: "Filter",
  //   icon: <Filter size={18} />,
  //   path: "/dashboard/filter",
  // },
];
  const navigate =
    useNavigate();


  const {
    logout,
  } = useAuth();

  const currentPath =
    window.location.pathname;

  async function handleLogout() {
    await logout();

    navigate(
      "/login",
      {
        replace: true,
      },
    );
  }

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-[#D6DEDE] bg-[#07393C] text-white lg:flex">
      <div className="flex h-20 items-center border-b border-white/10 px-6">
       

        <div className="ml-3">
          <div className="text-lg font-black tracking-[0.18em]">
            Spark Go
          </div>

          <div className="text-[10px] text-white/50">
          {t("sidebar.operations", "Operations Dashboard")}
            
          </div>
        </div>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-6">
        {items.map((item) => {
          const active =
            currentPath === item.path;

          return (
            <button
              key={item.path}
              type="button"
              onClick={() =>
                navigate(
                  item.path,
                )
              }
              className={[
                "flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-semibold transition",

                active
                  ? "bg-white text-[#07393C] shadow-sm"
                  : "text-white/70 hover:bg-white/10 hover:text-white",
              ].join(" ")}
            >
              {item.icon}

              <span>
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-3">
        <button
          type="button"
          onClick={() =>
            void handleLogout()
          }
          className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-white/70 transition hover:bg-white/10 hover:text-white"
        >
          <LogOut size={18} />
  {t("auth.logout", "Logout")}
          
        </button>
      </div>
    </aside>
  );
}