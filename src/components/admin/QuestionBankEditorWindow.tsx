'use client';

import React, { useState, useMemo } from 'react';
import {
  ArrowLeft,
  Send,
  Eye,
  Edit3,
  BookOpen,
  Layers,
  Sparkles,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { BankQuestion, MockTest, Question, QuestionType } from '@/types';
import { createDefaultQuestion, generateUniqueId } from '@/lib/testStore';
import { QuestionNavigator } from '@/components/builder/QuestionNavigator';
import { QuestionEditor } from '@/components/builder/QuestionEditor';
import { StudentPreview } from '@/components/builder/StudentPreview';
import { PublishValidationModal } from '@/components/builder/PublishValidationModal';

interface QuestionBankEditorWindowProps {
  existingSubjects: string[];
  onCancel: () => void;
  onPostQuestions: (
    questions: Omit<BankQuestion, 'id' | 'createdAt' | 'updatedAt'>[]
  ) => Promise<{ addedCount: number; duplicateCount: number }>;
}

function toCorrectAnswerText(q: Question): string {
  if (q.type === 'single_choice') {
    const correct = q.options?.find((o) => o.isCorrect);
    return correct?.text || '';
  }
  if (q.type === 'multiple_choice') {
    return (q.options || [])
      .filter((o) => o.isCorrect)
      .map((o) => o.text)
      .join('; ');
  }
  if (q.type === 'numerical') {
    return q.expectedNumericAnswer !== undefined && q.expectedNumericAnswer !== null
      ? String(q.expectedNumericAnswer)
      : '';
  }
  return q.sampleAnswer || q.subjectiveGuidelines || '';
}

export const QuestionBankEditorWindow: React.FC<QuestionBankEditorWindowProps> = ({
  existingSubjects,
  onCancel,
  onPostQuestions,
}) => {
  const defaultSubject = existingSubjects[0] || 'Physics';
  const [draftBatchId] = useState(() => generateUniqueId('test'));

  const [subject, setSubject] = useState(defaultSubject);
  const [topic, setTopic] = useState('General');
  const [difficulty, setDifficulty] = useState<'Easy' | 'Medium' | 'Hard'>('Medium');

  const [questions, setQuestions] = useState<Question[]>(() => [
    createDefaultQuestion(draftBatchId, 1, 'single_choice'),
  ]);
  const [activeQuestionId, setActiveQuestionId] = useState<string>(questions[0]?.id || '');
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  const [isValidationModalOpen, setIsValidationModalOpen] = useState(false);
  const [isPosting, setIsPosting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeIndex = questions.findIndex((q) => q.id === activeQuestionId);
  const activeQuestion = activeIndex !== -1 ? questions[activeIndex] : questions[0];

  const previewTest: MockTest = useMemo(
    () => ({
      id: draftBatchId,
      title: `${subject.trim() || 'General'} — Question Bank Preview`,
      subject: subject.trim() || 'General',
      topicName: topic.trim() || 'General',
      questionCount: questions.length,
      durationMinutes: Math.max(10, questions.length * 2),
      totalAttempts: 0,
      status: 'draft',
      questions,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }),
    [draftBatchId, subject, topic, questions]
  );

  const handleAddQuestion = (type: QuestionType) => {
    const nextOrder = questions.length + 1;
    const created = createDefaultQuestion(draftBatchId, nextOrder, type);
    setQuestions((prev) => [...prev, created]);
    setActiveQuestionId(created.id);
    setMode('edit');
  };

  const handleUpdateQuestion = (updated: Question) => {
    setQuestions((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
  };

  const handleDuplicateQuestion = (id: string) => {
    const source = questions.find((q) => q.id === id);
    if (!source) return;

    const newId = generateUniqueId('q');
    const now = new Date().toISOString();
    const cloned: Question = {
      ...source,
      id: newId,
      order: questions.length + 1,
      options: source.options?.map((o, idx) => ({
        ...o,
        id: `${newId}-opt-${idx + 1}`,
      })),
      createdAt: now,
      updatedAt: now,
    };
    setQuestions((prev) => [...prev, cloned]);
    setActiveQuestionId(cloned.id);
  };

  const handleDeleteQuestion = (id: string) => {
    setQuestions((prev) => {
      const remaining = prev
        .filter((q) => q.id !== id)
        .map((q, idx) => ({ ...q, order: idx + 1 }));

      if (remaining.length === 0) {
        const fresh = createDefaultQuestion(draftBatchId, 1, 'single_choice');
        setActiveQuestionId(fresh.id);
        return [fresh];
      }

      if (activeQuestionId === id) {
        setActiveQuestionId(remaining[0].id);
      }
      return remaining;
    });
  };

  const handleMoveQuestion = (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= questions.length) return;

    const reordered = [...questions];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    setQuestions(reordered.map((q, idx) => ({ ...q, order: idx + 1 })));
  };

  const handleConfirmPost = async () => {
    setErrorMsg(null);
    const cleanSubject = subject.trim();
    if (!cleanSubject) {
      setErrorMsg('Please specify a Subject before posting questions to the Question Bank.');
      return;
    }

    const cleanTopic = topic.trim() || 'General';
    const payload: Omit<BankQuestion, 'id' | 'createdAt' | 'updatedAt'>[] = questions.map((q) => ({
      statement: q.statement.trim(),
      subject: cleanSubject,
      topic: cleanTopic,
      difficulty,
      type: q.type,
      options: q.options,
      correctAnswer: toCorrectAnswerText(q),
      explanation: q.explanation?.trim() || undefined,
      marks: q.marks || 4,
      negativeMarks: q.negativeMarks ?? 1,
      imageUrl: q.imageUrl,
    }));

    setIsPosting(true);
    try {
      await onPostQuestions(payload);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to post questions to the Question Bank.');
    } finally {
      setIsPosting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Editor Header & Metadata Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Question Bank</span>
            </button>

            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono font-bold tracking-widest text-[#E14D45] uppercase">
                  QUESTION BANK EDITOR WINDOW
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
                Write &amp; Post Questions to the Platform
              </h2>
            </div>
          </div>

          {/* Mode Toggle & Post CTA */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => setMode('edit')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  mode === 'edit'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Editor</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('preview')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  mode === 'preview'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Student Preview</span>
              </button>
            </div>

            <button
              type="button"
              disabled={isPosting}
              onClick={() => setIsValidationModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#E14D45] hover:bg-[#CC3F37] text-white text-xs font-bold shadow-xs active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {isPosting
                  ? 'Posting...'
                  : `Post ${questions.length} ${questions.length === 1 ? 'Question' : 'Questions'} to Bank`}
              </span>
            </button>
          </div>
        </div>

        {/* Question Bank Target Classification Controls */}
        <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label
              htmlFor="qb-editor-subject"
              className="flex items-center gap-1.5 text-[11px] font-mono font-bold text-slate-600 uppercase"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#E14D45]" />
              <span>Target Subject</span>
            </label>
            <input
              id="qb-editor-subject"
              list="qb-editor-subjects-list"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g., Physics, Data Structures, Mathematics"
              className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50/70 text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#E14D45]/25 focus:border-[#E14D45] focus:bg-white"
            />
            <datalist id="qb-editor-subjects-list">
              {existingSubjects.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="qb-editor-topic"
              className="flex items-center gap-1.5 text-[11px] font-mono font-bold text-slate-600 uppercase"
            >
              <Layers className="w-3.5 h-3.5 text-[#4F46E5]" />
              <span>Topic / Chapter</span>
            </label>
            <input
              id="qb-editor-topic"
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g., Thermodynamics, Graph Algorithms"
              className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50/70 text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#E14D45]/25 focus:border-[#E14D45] focus:bg-white"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="qb-editor-difficulty"
              className="flex items-center gap-1.5 text-[11px] font-mono font-bold text-slate-600 uppercase"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>Difficulty Level</span>
            </label>
            <select
              id="qb-editor-difficulty"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as 'Easy' | 'Medium' | 'Hard')}
              className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50/70 text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#E14D45]/25 focus:border-[#E14D45] focus:bg-white"
            >
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Main Editor or Student Preview Workspace */}
      {mode === 'preview' ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 sm:p-6">
          <StudentPreview
            test={previewTest}
            questions={questions}
            onExitPreview={() => setMode('edit')}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Question Navigator */}
          <div className="lg:col-span-4 xl:col-span-3">
            <QuestionNavigator
              questions={questions}
              activeQuestionId={activeQuestion?.id || ''}
              onSelectQuestion={(id) => setActiveQuestionId(id)}
              onAddQuestion={handleAddQuestion}
              onMoveQuestion={handleMoveQuestion}
              totalDurationMinutes={previewTest.durationMinutes}
            />
          </div>

          {/* Right Column: Rich Question Editor */}
          <div className="lg:col-span-8 xl:col-span-9">
            {activeQuestion ? (
              <QuestionEditor
                question={activeQuestion}
                questionNumber={activeIndex !== -1 ? activeIndex + 1 : 1}
                totalQuestions={questions.length}
                onUpdateQuestion={handleUpdateQuestion}
                onDuplicateQuestion={handleDuplicateQuestion}
                onDeleteQuestion={handleDeleteQuestion}
              />
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                <CheckCircle2 className="w-6 h-6 text-slate-300" />
                <span>Select or add a question from the navigator to start writing.</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Pre-Post Validation Modal */}
      <PublishValidationModal
        isOpen={isValidationModalOpen}
        onClose={() => setIsValidationModalOpen(false)}
        questions={questions}
        onConfirmPublish={handleConfirmPost}
        onJumpToQuestion={(id) => {
          setMode('edit');
          setActiveQuestionId(id);
        }}
      />
    </div>
  );
};
