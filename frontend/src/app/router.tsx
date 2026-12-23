import { createBrowserRouter } from "react-router";
import { DashboardPage } from "@/pages/dashboard";
import { SectionPage } from "@/pages/section";
import { CabinetLayout } from "./layout/cabinet-layout";
import { RequireSession } from "./routing/require-session";
import { ApplicationError } from "./routing/application-error";

export const router = createBrowserRouter([{
  errorElement: <ApplicationError />,
  children: [
  {
    path: "/login",
    lazy: async () => ({
      Component: (await import("@/pages/login")).LoginPage,
    }),
  },
  {
    element: <RequireSession role="ADMIN" />,
    children: [
      {
        path: "/admin",
        lazy: async () => ({
          Component: (await import("@/pages/admin")).AdminPage,
        }),
      },
    ],
  },
  {
    element: <RequireSession />,
    children: [
      {
        path: "/support",
        lazy: async () => {
          const { AdminPage } = await import("@/pages/admin");
          return { Component: () => <AdminPage support /> };
        },
      },
    ],
  },
  {
    element: <RequireSession role="STUDENT" />,
    children: [
      {
        element: <CabinetLayout family />,
        children: [
          {
            path: "/student/works",
            lazy: async () => ({
              Component: (await import("@/pages/family")).FamilyWorks,
            }),
          },
          {
            path: "/student/progress",
            lazy: async () => ({
              Component: (await import("@/pages/family")).FamilyProgress,
            }),
          },
          {
            path: "/student",
            lazy: async () => ({
              Component: (await import("@/pages/family")).FamilyHome,
            }),
          },
          {
            path: "/student/work/:id",
            lazy: async () => ({
              Component: (await import("@/pages/family")).StudentWork,
            }),
          },
          {
            path: "/student/schedule",
            lazy: async () => ({
              Component: (await import("@/pages/schedule")).SchedulePage,
            }),
          },
          {
            path: "/student/materials",
            lazy: async () => ({
              Component: (await import("@/pages/materials")).PublishedCourses,
            }),
          },
          {
            path: "/student/materials/:courseId",
            lazy: async () => ({
              Component: (await import("@/pages/materials")).PublishedCourse,
            }),
          },
          {
            path: "/student/notifications",
            lazy: async () => ({
              Component: (await import("@/pages/notifications"))
                .NotificationsPage,
            }),
          },
        ],
      },
    ],
  },
  {
    element: <RequireSession role="PARENT" />,
    children: [
      {
        element: <CabinetLayout family />,
        children: [
          {
            path: "/parent/notifications",
            lazy: async () => ({
              Component: (await import("@/pages/notifications"))
                .NotificationsPage,
            }),
          },
          {
            path: "/parent/schedule",
            lazy: async () => ({
              Component: (await import("@/pages/family")).FamilyCalendar,
            }),
          },
          {
            path: "/parent/finances",
            lazy: async () => ({
              Component: (await import("@/pages/finance")).ParentFinance,
            }),
          },
          {
            path: "/parent/progress",
            lazy: async () => ({
              Component: (await import("@/pages/family")).FamilyProgress,
            }),
          },
          {
            path: "/parent",
            lazy: async () => {
              const { FamilyHome } = await import("@/pages/family");
              return { Component: () => <FamilyHome parent /> };
            },
          },
        ],
      },
    ],
  },
  {
    element: <RequireSession role="TUTOR" />,
    children: [
      {
        element: <CabinetLayout />,
        children: [
          { index: true, element: <DashboardPage /> },
          {
            path: "/students",
            lazy: async () => ({
              Component: (await import("@/pages/students")).StudentsPage,
            }),
          },
          {
            path: "/students/groups/:groupId",
            lazy: async () => ({
              Component: (await import("@/pages/students")).StudentsPage,
            }),
          },
          {
            path: "/students/:studentId",
            lazy: async () => ({
              Component: (await import("@/pages/students")).StudentsPage,
            }),
          },
          {
            path: "/schedule",
            lazy: async () => ({
              Component: (await import("@/pages/schedule")).SchedulePage,
            }),
          },
          {
            path: "/assignments",
            lazy: async () => ({
              Component: (await import("@/pages/assignments")).AssignmentsPage,
            }),
          },
          {
            path: "/finances",
            lazy: async () => ({
              Component: (await import("@/pages/finance")).FinancePage,
            }),
          },
          {
            path: "/materials",
            lazy: async () => ({
              Component: (await import("@/pages/materials")).MaterialsPage,
            }),
          },
          {
            path: "/materials/courses/:courseId",
            lazy: async () => ({
              Component: (await import("@/pages/materials")).CoursePage,
            }),
          },
          {
            path: "/materials/courses/:courseId/tests/:testId",
            lazy: async () => ({
              Component: (await import("@/pages/materials")).TestEditorPage,
            }),
          },
          {
            path: "/analytics",
            lazy: async () => ({
              Component: (await import("@/pages/analytics")).AnalyticsPage,
            }),
          },
          {
            path: "/notifications",
            lazy: async () => ({
              Component: (await import("@/pages/notifications"))
                .NotificationsPage,
            }),
          },
          { path: "*", element: <SectionPage title="Страница не найдена" /> },
        ],
      },
    ],
  },
  ],
}]);
