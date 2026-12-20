import { parseSentence } from './analysis';

const sentence =
  'The committee has postponed the decision which was expected last week, citing concerns that the proposal, if implemented hastily, could undermine public trust.';

export const sampleResponse = {
  annotations: [
    ['subject', 'The committee'],
    [
      'predicate',
      'has postponed',
      'note=现在完成时，强调推迟决定对现在的影响。',
    ],
    ['object', 'the decision'],
    ['attributive', 'which was expected last week', 'clause', 'head=decision'],
    ['connector', 'which', 'note=关系代词，在从句中作主语。'],
    ['predicate', 'was expected', 'passive'],
    ['adverbial', 'last week'],
    [
      'adverbial',
      'citing concerns that the proposal, if implemented hastily, could undermine public trust',
      'present_participle',
      'label=原因状语',
      'note=现在分词短语，说明委员会推迟决定的原因。',
    ],
    ['predicate', 'citing'],
    ['object', 'concerns'],
    [
      'appositive',
      'that the proposal, if implemented hastily, could undermine public trust',
      'clause',
      'head=concerns',
    ],
    ['connector', 'that'],
    ['subject', 'the proposal'],
    [
      'adverbial',
      'if implemented hastily',
      'clause',
      'label=条件状语从句',
      'restore=if the proposal is implemented hastily',
    ],
    ['connector', 'if'],
    ['predicate', 'implemented', 'passive'],
    ['adverbial', 'hastily'],
    ['predicate', 'could undermine'],
    ['object', 'public trust'],
  ],
};

export const sampleAnalysis = parseSentence(sentence, sampleResponse);
