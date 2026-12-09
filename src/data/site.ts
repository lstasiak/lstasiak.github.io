// Everything personal on the site lives in this folder: edit the data, not the components.

export const site = {
  name: 'Łukasz Stasiak',
  role: 'Machine Learning Engineer',
  url: 'https://lstasiak.github.io',
  description:
    'Machine learning engineer working in Python: deep learning for sensor and scientific data, processing of large datasets, and backend services. Author of Emblema.',
  github: 'https://github.com/lstasiak',
  linkedin: 'https://www.linkedin.com/in/lukasz--stasiak/',
  // Optional. Leave null to hide; e.g. email: 'name@example.com', cv: '/cv.pdf' (put the file in public/).
  email: null as string | null,
  cv: null as string | null,
  // Labels of the sensor streams in the hero mosaic, top to bottom (up to seven).
  // null keeps the intensive-care channels: heart rate, SpO₂, arterial BP, resp. rate, temperature, lactate, glucose.
  heroChannels: null as string[] | null,
};

export const about = {
  paragraphs: [
    'Software engineer combining backend engineering with applied machine learning. I have worked in product teams on both backend services and ML solutions, with experience in event-driven architectures, scalable asynchronous services and end-to-end ML systems. I am particularly interested in deep learning, representation learning and high-dimensional data analysis.',
    'Emblema, my current project, combines both: a research question about self-supervised learning, answered with a layered codebase, a containerised stack and an evaluation protocol fixed before the experiments.',
  ],
  offHours:
    'Away from the keyboard I walk my dog, practise archery and try new coffees and ways of brewing them. I enjoy travelling and getting to know other cultures, and I’m especially interested in the history of Japan. Favourite places to get lost in: Middle-earth, Westeros, Arrakis, the Marvel multiverse and the timelines of Christopher Nolan’s films.',
};

// Add `school` to an entry to show the university under it.
export const education: {
  degree: string;
  field: string;
  thesis?: string;
  thesisUrl?: string;
  detail?: string;
  school?: string;
}[] = [
  {
    degree: 'MSc Eng.',
    field: 'Big Data Analytics',
    thesis: 'The role of dimensionality reduction in a neural network system for identifying phase transitions',
    thesisUrl: 'https://github.com/lstasiak/ISING_NN_PCA',
  },
  {
    degree: 'MSc Eng.',
    field: 'Robotics and Control Systems',
    thesis: 'Neural network-based payload determination for a moving excavator',
    thesisUrl: 'https://github.com/lstasiak/Neural_network-based_weighing_system',
  },
  {
    degree: 'BSc Eng.',
    field: 'Biomedical Engineering',
    thesis: 'Design of a vibration platform for rehabilitation',
    detail: 'Problem analysis, mathematical model, complete CAD design of the structure and a cost estimate of its components.',
  },
];

export const skills = [
  {
    group: 'Machine learning',
    items: ['PyTorch', 'TensorFlow / Keras', 'scikit-learn', 'XGBoost', 'ONNX Runtime', 'MLflow'],
  },
  {
    group: 'Data at scale',
    items: ['Apache Spark', 'Kafka', 'Elasticsearch', 'pandas', 'PyArrow', 'PostgreSQL', 'MySQL'],
  },
  {
    group: 'Backend and infrastructure',
    items: ['FastAPI', 'Django', 'Celery', 'RabbitMQ', 'SQLAlchemy', 'Docker', 'OpenTelemetry'],
  },
  {
    group: 'Engineering practice',
    items: ['Typed Python (mypy, ty)', 'Ruff', 'pytest and Hypothesis', 'import-linter', 'CI with GitHub Actions', 'Pre-registered evaluation'],
  },
  {
    group: 'Languages',
    items: ['Python', 'C++', 'Scala', 'SQL'],
  },
];
