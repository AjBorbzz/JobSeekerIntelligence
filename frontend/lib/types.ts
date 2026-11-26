export type WorkType = "full_time" | "part_time" | "freelance" | "contract" | "unknown";
export const workTypes: WorkType[] = ["full_time", "part_time", "freelance", "contract", "unknown"];

export interface JobData {
  title: string;
  company: string | null;
  job_overview: string;
  type_of_work: WorkType;
  source_url: string | null;
  hours_per_week: number | null;
  salary: string | null;
  date_updated: string | null;
}

export interface Job extends JobData {
  id: string;
  created_at: string;
}

export interface Analysis {
  job_id: string;
  role_category: string;
  role_summary: string;
  seniority: string;
  required_skills: string[];
  preferred_skills: string[];
  tech_stack: string[];
  responsibilities: string[];
  employer_pain_points: string[];
  business_problem: string | null;
  expected_deliverables: string[];
  evidence: { category: string; claim: string; source_text: string }[];
}

export interface ResumeSummary {
  id: string;
  filename: string;
  created_at: string;
  size_bytes: number;
}

export interface ResumeAssessment {
  id: string;
  kind: "required_skill" | "preferred_skill" | "experience";
  requirement: string;
  status: "matched" | "partial" | "not_evidenced";
  evidence: string[];
  explanation: string;
}

export interface ResumeMatch {
  resume_id: string;
  job_id: string;
  evaluated_at: string;
  model: string;
  overall_score: number;
  skill_score: number | null;
  experience_score: number | null;
  assessments: ResumeAssessment[];
  recommendations: { criterion_id: string; guidance: string }[];
}

export interface ScoreComponent {
  name: string;
  score: number;
  weight: number;
  details: string[];
}

export interface Score {
  semantic_score?: number;
  cosine_similarity?: number;
  embedding_model?: string;
  overall_score?: number;
  components?: ScoreComponent[];
  matched_required_skills?: string[];
  missing_required_skills?: string[];
  matched_preferred_skills?: string[];
  missing_preferred_skills?: string[];
  constraint_notes?: string[];
}

export interface RelevanceRun {
  id: number;
  kind: "semantic" | "hybrid";
  criteria: { query?: string };
  result: Score;
  saved_at: string;
}

export interface Proposal {
  project_name: string;
  objective: string;
  problem_statement: string;
  why_relevant: string;
  complexity: string;
  search_query: string;
  job_relevance_score: number;
  generated_by: string;
  tech_stack: string[];
  features: { name: string; description: string; job_relevance: string }[];
  architecture: { name: string; responsibility: string; technologies: string[] }[];
  data_flow: string[];
  implementation_steps: { order: number; title: string; description: string }[];
  alignment: { job_requirement: string; project_evidence: string }[];
  demo_scenario: string;
  acceptance_criteria: string[];
  out_of_scope: string[];
}

export interface Evaluation {
  evaluated_by: string;
  summary: string;
  poc_relevance_score: number;
  requirement_coverage_score: number;
  explicit_skill_coverage_score: number | null;
  matched_required_skills: string[];
  missing_required_skills: string[];
  coverage_components: { requirement_type: string; score: number; covered: number; partial: number; missing: number }[];
  strengths: string[];
  gaps: string[];
  unnecessary_complexity: string[];
  requirement_evaluations: { requirement_id: string; status: string; explanation: string; project_evidence: string[] }[];
}

export interface JobImport {
  job: Job;
  warnings: string[];
  created?: boolean;
}

export interface GreenhouseCandidate {
  external_id: number;
  data: JobData;
  location: string | null;
  warnings: string[];
}

export interface GreenhouseSearch {
  candidates: GreenhouseCandidate[];
  matched_count: number;
  warnings: string[];
}
