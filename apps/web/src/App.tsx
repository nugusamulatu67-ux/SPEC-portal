import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { LoadingState } from '@/components/common';
import { ScrollManager } from '@/components/seo';
import { PublicLayout, AuthLayout } from '@/components/layout/public-layout';
import { MemberLayout, AdminLayout, OrganizerLayout } from '@/components/layout/portal-layout';
import {
  GuestRoute,
  MemberRoute,
  OrganizerRoute,
  ProtectedRoute,
  StaffRoute,
  SuperAdminRoute,
} from '@/components/route-guards';

const HomePage = lazy(() => import('@/pages/public/home'));
const AboutPage = lazy(() => import('@/pages/public/about'));
const TeamPage = lazy(() => import('@/pages/public/team'));
const EventsPage = lazy(() => import('@/pages/public/events'));
const EventDetailPage = lazy(() => import('@/pages/public/event-detail'));
const ProjectsPage = lazy(() => import('@/pages/public/projects'));
const ProjectDetailPage = lazy(() => import('@/pages/public/project-detail'));
const LearningPage = lazy(() => import('@/pages/public/learning'));
const LearningDetailPage = lazy(() => import('@/pages/public/learning-detail'));
const ContactPage = lazy(() => import('@/pages/public/contact'));
const VerifyCertificatePage = lazy(() => import('@/pages/public/verify-certificate'));
const LegalPage = lazy(() => import('@/pages/public/legal'));
const NotFoundPage = lazy(() => import('@/pages/public/not-found'));

const LoginPage = lazy(() => import('@/pages/auth/login'));
const RegisterPage = lazy(() => import('@/pages/auth/register'));
const ForgotPasswordPage = lazy(() => import('@/pages/auth/forgot-password'));
const ResetPasswordPage = lazy(() => import('@/pages/auth/reset-password'));
const VerifyEmailPage = lazy(() => import('@/pages/auth/verify-email'));
const MembershipStatusPage = lazy(() => import('@/pages/member/membership-status'));

const DashboardPage = lazy(() => import('@/pages/member/dashboard'));
const ProfilePage = lazy(() => import('@/pages/member/profile'));
const MemberLearningPage = lazy(() => import('@/pages/member/learning'));
const MemberLearningDetailPage = lazy(() => import('@/pages/member/learning-detail'));
const LessonPage = lazy(() => import('@/pages/member/lesson'));
const ChallengesPage = lazy(() => import('@/pages/member/challenges'));
const ChallengeDetailPage = lazy(() => import('@/pages/member/challenge-detail'));
const MemberProjectsPage = lazy(() => import('@/pages/member/projects'));
const NewProjectPage = lazy(() => import('@/pages/member/project-new'));
const MemberProjectDetailPage = lazy(() => import('@/pages/member/project-detail'));
const MemberEventsPage = lazy(() => import('@/pages/member/events'));
const CommunityPage = lazy(() => import('@/pages/member/community'));
const DiscussionPage = lazy(() => import('@/pages/member/discussion'));
const OpportunitiesPage = lazy(() => import('@/pages/member/opportunities'));
const AchievementsPage = lazy(() => import('@/pages/member/achievements'));
const NotificationsPage = lazy(() => import('@/pages/member/notifications'));
const MemberAnnouncementsPage = lazy(() => import('@/pages/member/announcements'));
const CertificatesPage = lazy(() => import('@/pages/member/certificates'));
const SettingsPage = lazy(() => import('@/pages/member/settings'));
const OrganizerEventsPage = lazy(() => import('@/pages/organizer/events'));

const AdminDashboardPage = lazy(() => import('@/pages/admin/dashboard'));
const ApplicationsPage = lazy(() => import('@/pages/admin/applications'));
const AdminMembersPage = lazy(() => import('@/pages/admin/members'));
const AdminEventsPage = lazy(() => import('@/pages/admin/events'));
const AdminProjectsPage = lazy(() => import('@/pages/admin/projects'));
const AdminLearningPage = lazy(() => import('@/pages/admin/learning'));
const AdminChallengesPage = lazy(() => import('@/pages/admin/challenges'));
const ModerationPage = lazy(() => import('@/pages/admin/moderation'));
const AdminAnnouncementsPage = lazy(() => import('@/pages/admin/announcements'));
const AdminOpportunitiesPage = lazy(() => import('@/pages/admin/opportunities'));
const AdminLeadershipPage = lazy(() => import('@/pages/admin/leadership'));
const AdminContactPage = lazy(() => import('@/pages/admin/contact'));
const AdminCertificatesPage = lazy(() => import('@/pages/admin/certificates'));
const ReportsPage = lazy(() => import('@/pages/admin/reports'));
const AuditPage = lazy(() => import('@/pages/admin/audit'));
const AdminSettingsPage = lazy(() => import('@/pages/admin/settings'));

function PageFallback() {
  return (
    <div className="container-page py-16">
      <LoadingState cards={3} />
    </div>
  );
}

export default function App() {
  return (
    <>
      <ScrollManager />
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route index element={<HomePage />} />
            <Route path="about" element={<AboutPage />} />
            <Route path="team" element={<TeamPage />} />
            <Route path="events" element={<EventsPage />} />
            <Route path="events/:slug" element={<EventDetailPage />} />
            <Route path="projects" element={<ProjectsPage />} />
            <Route path="projects/:projectId" element={<ProjectDetailPage />} />
            <Route path="learn" element={<LearningPage />} />
            <Route path="learn/:trackId" element={<LearningDetailPage />} />
            <Route path="contact" element={<ContactPage />} />
            <Route path="verify-certificate" element={<VerifyCertificatePage />} />
            <Route path="privacy" element={<LegalPage />} />
            <Route path="terms" element={<LegalPage />} />
            <Route path="accessibility" element={<LegalPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>

          <Route element={<GuestRoute />}>
            <Route
              path="login"
              element={
                <AuthLayout>
                  <LoginPage />
                </AuthLayout>
              }
            />
            <Route
              path="register"
              element={
                <AuthLayout>
                  <RegisterPage />
                </AuthLayout>
              }
            />
            <Route
              path="forgot-password"
              element={
                <AuthLayout>
                  <ForgotPasswordPage />
                </AuthLayout>
              }
            />
            <Route
              path="reset-password"
              element={
                <AuthLayout>
                  <ResetPasswordPage />
                </AuthLayout>
              }
            />
          </Route>
          <Route
            path="verify-email"
            element={
              <AuthLayout>
                <VerifyEmailPage />
              </AuthLayout>
            }
          />
          <Route element={<ProtectedRoute />}>
            <Route path="membership-status" element={<MemberLayout />}>
              <Route index element={<MembershipStatusPage />} />
            </Route>
          </Route>

          <Route element={<ProtectedRoute />}>
            <Route path="app" element={<MemberLayout />}>
              <Route index element={<DashboardPage />} />
              <Route element={<MemberRoute />}>
                <Route path="profile" element={<ProfilePage />} />
                <Route path="learning" element={<MemberLearningPage />} />
                <Route path="learning/:trackId" element={<MemberLearningDetailPage />} />
                <Route path="learning/:trackId/lessons/:lessonId" element={<LessonPage />} />
                <Route path="challenges" element={<ChallengesPage />} />
                <Route path="challenges/:challengeId" element={<ChallengeDetailPage />} />
                <Route path="projects" element={<MemberProjectsPage />} />
                <Route path="projects/new" element={<NewProjectPage />} />
                <Route path="projects/:projectId" element={<MemberProjectDetailPage />} />
                <Route path="events" element={<MemberEventsPage />} />
                <Route path="community" element={<CommunityPage />} />
                <Route path="community/:threadId" element={<DiscussionPage />} />
                <Route path="opportunities" element={<OpportunitiesPage />} />
                <Route path="achievements" element={<AchievementsPage />} />
                <Route path="announcements" element={<MemberAnnouncementsPage />} />
                <Route path="certificates" element={<CertificatesPage />} />
              </Route>
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>
          </Route>

          <Route element={<OrganizerRoute />}>
            <Route path="organizer" element={<OrganizerLayout />}>
              <Route path="events" element={<OrganizerEventsPage />} />
            </Route>
          </Route>

          <Route element={<StaffRoute />}>
            <Route path="admin" element={<AdminLayout />}>
              <Route index element={<AdminDashboardPage />} />
              <Route path="applications" element={<ApplicationsPage />} />
              <Route path="members" element={<AdminMembersPage />} />
              <Route path="members/:id" element={<AdminMembersPage />} />
              <Route path="events" element={<AdminEventsPage />} />
              <Route path="projects" element={<AdminProjectsPage />} />
              <Route path="learning" element={<AdminLearningPage />} />
              <Route path="challenges" element={<AdminChallengesPage />} />
              <Route path="moderation" element={<ModerationPage />} />
              <Route path="announcements" element={<AdminAnnouncementsPage />} />
              <Route path="opportunities" element={<AdminOpportunitiesPage />} />
              <Route path="leadership" element={<AdminLeadershipPage />} />
              <Route path="contact" element={<AdminContactPage />} />
              <Route path="certificates" element={<AdminCertificatesPage />} />
              <Route path="reports" element={<ReportsPage />} />
              <Route element={<SuperAdminRoute />}>
                <Route path="audit" element={<AuditPage />} />
                <Route path="settings" element={<AdminSettingsPage />} />
              </Route>
            </Route>
          </Route>
        </Routes>
      </Suspense>
    </>
  );
}
