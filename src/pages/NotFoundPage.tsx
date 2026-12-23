import { ArrowLeft, Home } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";

export default function NotFoundPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <main className="min-h-screen bg-[#F0EDEE] p-4 md:p-6">
      <div className="mx-auto flex min-h-[calc(100vh-2rem)] max-w-3xl items-center justify-center rounded-[28px] border border-[#D6DEDE] bg-white px-6 py-12 text-center shadow-[0_30px_80px_rgba(7,57,60,0.14)] md:min-h-[calc(100vh-3rem)]">
        <div className="flex max-w-md flex-col items-center">
          <p className="text-8xl font-extrabold tracking-tight text-[#07393C] sm:text-9xl">
            404
          </p>
          <h1 className="mt-4 text-2xl font-bold text-[#07393C] sm:text-3xl">
            {t("notFound.title", "Page not found")}
          </h1>
          <p className="mt-3 text-base text-gray-500">
            {t(
              "notFound.description",
              "The page you're looking for doesn't exist or has been moved.",
            )}
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#D6DEDE] px-5 py-3 text-sm font-semibold text-[#07393C] transition hover:bg-[#F0EDEE]"
            >
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
              {t("notFound.goBack", "Go back")}
            </button>
            <Link
              to="/"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#07393C] px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90"
            >
              <Home className="h-4 w-4" />
              {t("notFound.goHome", "Go to home")}
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
