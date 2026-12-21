import { lazy, type ComponentType, type ReactNode } from 'react'
import { createHashRouter } from 'react-router'
import { NotFound, RouteError } from './RouteFallbacks'
import { Shell } from './Shell'
import { Start } from './StartPage'
import { WithContent, type ItemScope } from './WithContent'
import type { BodyRef } from '@/content/meta'
import { conceptItems } from '@/content/conceptItems'

/** Each page is its own chunk, loaded on first visit. */
function page<K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) {
  return lazy(async () => ({ default: (await load())[name] }))
}

const Dashboard = page(() => import('@/features/dashboard/DashboardPage'), 'DashboardPage')
const Diagnostic = page(() => import('@/features/diagnostic/DiagnosticPage'), 'DiagnosticPage')
const Modules = page(() => import('@/features/modules/ModulesPage'), 'ModulesPage')
const ModuleDetail = page(() => import('@/features/modules/ModuleDetailPage'), 'ModuleDetailPage')
const QuestionPage = page(() => import('@/features/modules/QuestionPage'), 'QuestionPage')
const Session = page(() => import('@/features/session/SessionPage'), 'SessionPage')
const SessionReport = page(() => import('@/features/session/ReportPage'), 'ReportPage')
const Exam = page(() => import('@/features/exam/ExamPage'), 'ExamPage')
const Trainer = page(() => import('@/features/trainer/TrainerPage'), 'TrainerPage')
const Flashcards = page(() => import('@/features/flashcards/FlashcardsPage'), 'FlashcardsPage')
const Bookmarks = page(() => import('@/features/bookmarks/BookmarksPage'), 'BookmarksPage')
const Analytics = page(() => import('@/features/analytics/AnalyticsPage'), 'AnalyticsPage')
const Scoring = page(() => import('@/features/analytics/ScoringPage'), 'ScoringPage')
const Settings = page(() => import('@/features/settings/SettingsPage'), 'SettingsPage')
const SyncConflicts = page(() => import('@/features/sync/ConflictsPage'), 'ConflictsPage')
const Labs = page(() => import('@/features/lab/LabListPage'), 'LabListPage')
const Lab = page(() => import('@/features/lab/LabPage'), 'LabPage')
const Incidents = page(() => import('@/features/incident/IncidentListPage'), 'IncidentListPage')
const Incident = page(() => import('@/features/incident/IncidentPage'), 'IncidentPage')
const Interviews = page(() => import('@/features/mock/MockListPage'), 'MockListPage')
const Interview = page(() => import('@/features/mock/MockPage'), 'MockPage')
const Track = page(() => import('@/features/track/TrackPage'), 'TrackPage')
const CodeLab = page(() => import('@/features/code/CodeLabPage'), 'CodeLabPage')
const ExercisePage = page(() => import('@/features/code/ExercisePage'), 'ExercisePage')
const Stories = page(() => import('@/features/stories/StoriesPage'), 'StoriesPage')
const Drills = page(() => import('@/features/drills/DrillsPage'), 'DrillsPage')
const Roadmap = page(() => import('@/features/roadmap/RoadmapPage'), 'RoadmapPage')
const Coverage = page(() => import('@/features/coverage/CoveragePage'), 'CoveragePage')
const Lessons = page(() => import('@/features/lessons/LessonsPage'), 'LessonsPage')
const Lesson = page(() => import('@/features/lessons/LessonPage'), 'LessonPage')
const Concepts = page(() => import('@/features/concepts/ConceptsPage'), 'ConceptsPage')
const Plan = page(() => import('@/features/plan/PlanPage'), 'PlanPage')
const Foundations = page(() => import('@/features/foundations/FoundationsPage'), 'FoundationsPage')
const Concept = page(() => import('@/features/concepts/ConceptPage'), 'ConceptPage')
const Search = page(() => import('@/features/search/SearchPage'), 'SearchPage')
const Comparisons = page(() => import('@/features/explorer/ComparisonPages'), 'ComparisonsPage')
const ComparisonDetail = page(() => import('@/features/explorer/ComparisonPages'), 'ComparisonPage')
const Paths = page(() => import('@/features/explorer/PathPages'), 'PathsPage')
const PathDetail = page(() => import('@/features/explorer/PathPages'), 'PathPage')
const Visualizers = page(() => import('@/features/visualizers/VisualizerPages'), 'VisualizersPage')
const VisualizerDetail = page(() => import('@/features/visualizers/VisualizerPages'), 'VisualizerPage')
const Projects = page(() => import('@/features/projects/ProjectsPage'), 'ProjectsPage')
const ProjectDetail = page(() => import('@/features/projects/ProjectPage'), 'ProjectPage')
const Specializations = page(() => import('@/features/specializations/SpecializationPages'), 'SpecializationsPage')
const SpecializationDetail = page(() => import('@/features/specializations/SpecializationPages'), 'SpecializationPage')
const Coach = page(() => import('@/features/coach/CoachPage'), 'CoachPage')
const StudyPlan = page(() => import('@/features/studyPlan/StudyPlanPage'), 'StudyPlanPage')
const Home = page(() => import('@/features/guided/HomePage'), 'HomePage')
const Learn = page(() => import('@/features/guided/HubPages'), 'LearnPage')
const Practise = page(() => import('@/features/guided/HubPages'), 'PractisePage')
const Assess = page(() => import('@/features/guided/HubPages'), 'AssessPage')
const Progress = page(() => import('@/features/guided/HubPages'), 'ProgressPage')
const GetStarted = page(() => import('@/features/guided/GetStartedPage'), 'GetStartedPage')

/** Pages that show item bodies: they render once the full content is loaded (see WithContent). */
const full = (element: ReactNode) => <WithContent>{element}</WithContent>
/** Pages that show a few known items: they load only those items' files (Part 9B, P9B.4). */
const scoped = (items: ItemScope, element: ReactNode) => <WithContent items={items}>{element}</WithContent>
const one =
  (kind: BodyRef['kind']): ItemScope =>
  (params) =>
    params.id ? [{ kind, id: params.id }] : []
/** Part 9B.1: a concept page loads its own lessons, primers and assessment items, not the whole curriculum. */
const conceptScope: ItemScope = (params, state) => (state.meta ? conceptItems(params.id ?? '', state.meta) : [])
const sessionItems: ItemScope = (params, state) =>
  (state.sessions[params.id ?? '']?.itemIds ?? []).map((id) => ({ kind: 'question' as const, id }))

export const routes = [
  {
    path: '/',
    element: <Shell />,
    errorElement: <RouteError />,
    children: [
      {
        // An error inside a page is shown inside the shell, so the navigation stays usable.
        errorElement: <RouteError />,
        children: [
          { index: true, element: <Start /> },
          { path: 'home', element: <Home /> },
          { path: 'dashboard', element: <Dashboard /> },
          { path: 'learn', element: <Learn /> },
          { path: 'practise', element: <Practise /> },
          { path: 'assess', element: <Assess /> },
          { path: 'progress', element: <Progress /> },
          { path: 'get-started', element: <GetStarted /> },
          { path: 'diagnostic', element: <Diagnostic /> },
          { path: 'modules', element: <Modules /> },
          { path: 'modules/:moduleId', element: <ModuleDetail /> },
          { path: 'question/:id', element: scoped(one('question'), <QuestionPage />) },
          { path: 'session/:id', element: scoped(sessionItems, <Session />) },
          { path: 'session/:id/report', element: scoped(sessionItems, <SessionReport />) },
          { path: 'exam', element: <Exam /> },
          { path: 'trainer', element: <Trainer /> },
          { path: 'flashcards', element: full(<Flashcards />) },
          { path: 'bookmarks', element: <Bookmarks /> },
          { path: 'analytics', element: <Analytics /> },
          { path: 'analytics/scoring', element: <Scoring /> },
          { path: 'settings', element: <Settings /> },
          { path: 'coach', element: <Coach /> },
          { path: 'sync/conflicts', element: <SyncConflicts /> },
          { path: 'lab', element: <Labs /> },
          { path: 'lab/:id', element: scoped(one('design'), <Lab />) },
          { path: 'incidents', element: <Incidents /> },
          { path: 'incidents/:id', element: scoped(one('incident'), <Incident />) },
          { path: 'interviews', element: full(<Interviews />) },
          { path: 'interviews/:id', element: full(<Interview />) },
          { path: 'track', element: <Track /> },
          { path: 'roadmap', element: full(<Roadmap />) },
          { path: 'code', element: <CodeLab /> },
          { path: 'drills', element: <Drills /> },
          { path: 'stories', element: <Stories /> },
          { path: 'code/:id', element: scoped(one('exercise'), <ExercisePage />) },
          { path: 'coverage', element: full(<Coverage />) },
          { path: 'lessons', element: full(<Lessons />) },
          { path: 'lessons/:id', element: scoped(one('lesson'), <Lesson />) },
          { path: 'concepts', element: <Concepts /> },
          { path: 'concepts/:id', element: scoped(conceptScope, <Concept />) },
          { path: 'plan', element: <Plan /> },
          { path: 'study-plan', element: <StudyPlan /> },
          { path: 'foundations', element: <Foundations /> },
          { path: 'search', element: <Search /> },
          { path: 'compare', element: <Comparisons /> },
          { path: 'compare/:id', element: <ComparisonDetail /> },
          { path: 'paths', element: <Paths /> },
          { path: 'paths/:id', element: <PathDetail /> },
          { path: 'visualizers', element: <Visualizers /> },
          { path: 'visualizers/:id', element: <VisualizerDetail /> },
          { path: 'projects', element: <Projects /> },
          { path: 'projects/:id', element: scoped(one('project'), <ProjectDetail />) },
          { path: 'specializations', element: full(<Specializations />) },
          { path: 'specializations/:id', element: full(<SpecializationDetail />) },
          { path: '*', element: <NotFound /> },
        ],
      },
    ],
  },
]

export function createAppRouter() {
  return createHashRouter(routes)
}
