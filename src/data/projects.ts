export interface Project {
  title: string;
  repo: string; // repository name under github.com/lstasiak
  kind: string;
  summary: string;
  tags: string[];
  live?: 'ising'; // a live simulation shown at the top of the card
}

// Emblema has its own section; these are the other projects, in display order.
export const projects: Project[] = [
  {
    title: 'Dog breed classifier API',
    repo: 'StanfordDogs-Classifier-FastApi',
    kind: 'Computer vision · API',
    summary:
      'A FastAPI service that classifies the breed of a dog from an uploaded photo: a PyTorch CNN trained with transfer learning on Stanford Dogs, token authorisation, Celery workers and Docker Compose.',
    tags: ['PyTorch', 'FastAPI', 'Celery', 'Docker'],
  },
  {
    title: 'Phase transitions with neural networks',
    repo: 'ISING_NN_PCA',
    kind: 'Research · MSc thesis',
    summary:
      'Estimating the phase transition of the 2D Ising model with deep neural networks, and comparing the results with data compressed by PCA.',
    tags: ['Keras / TensorFlow', 'PCA', 'Statistical physics'],
    live: 'ising',
  },
  {
    title: 'Twitter stream filter',
    repo: 'Scala_Twitter_Filter',
    kind: 'Streaming',
    summary: 'Real-time streaming and analysis of Twitter data with Spark Streaming and Kafka, written in Scala.',
    tags: ['Scala', 'Spark Streaming', 'Kafka'],
  },
  {
    title: 'Wavelets for time series',
    repo: 'Time_Series_Analysis_BDA',
    kind: 'Signal processing',
    summary:
      'A continuous wavelet transform of a time-series dataset, with neural networks trained on the transformed data.',
    tags: ['PyWavelets', 'PyTorch', 'Time series'],
  },
  {
    title: 'Image upload API',
    repo: 'django-image-upload-api',
    kind: 'Backend',
    summary: 'A Django API for uploading images that generates thumbnails according to the user’s subscription tier.',
    tags: ['Django', 'REST', 'Python'],
  },
  {
    title: 'Neural weighing system',
    repo: 'Neural_network-based_weighing_system',
    kind: 'Research · MSc thesis',
    summary:
      'Estimating the payload of a moving mini excavator with recurrent neural networks, from measurements taken in a laboratory at Wrocław University of Science and Technology.',
    tags: ['Keras', 'LSTM', 'Regression'],
  },
];
