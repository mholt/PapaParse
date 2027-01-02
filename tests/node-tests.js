"use strict";

var Papa = require("../papaparse.js");

var fs = require('fs');
var assert = require('assert');
var vm = require('vm');
var longSampleRawCsv = fs.readFileSync(__dirname + '/long-sample.csv', 'utf8');
var utf8BomSampleRawCsv = fs.readFileSync(__dirname + '/utf-8-bom-sample.csv', 'utf8');

function assertLongSampleParsedCorrectly(parsedCsv) {
	assert.equal(8, parsedCsv.data.length);
	assert.deepEqual(parsedCsv.data[0], [
		'Grant',
		'Dyer',
		'Donec.elementum@orciluctuset.example',
		'2013-11-23T02:30:31-08:00',
		'2014-05-31T01:06:56-07:00',
		'Magna Ut Associates',
		'ljenkins'
	]);
	assert.deepEqual(parsedCsv.data[7], [
		'Talon',
		'Salinas',
		'posuere.vulputate.lacus@Donecsollicitudin.example',
		'2015-01-31T09:19:02-08:00',
		'2014-12-17T04:59:18-08:00',
		'Aliquam Iaculis Incorporate',
		'Phasellus@Quisquetincidunt.example'
	]);
	assert.deepEqual(parsedCsv.meta, {
		"delimiter": ",",
		"linebreak": "\n",
		"aborted": false,
		"truncated": false,
		renamedHeaders: null,
		"cursor": 1209
	});
	assert.equal(parsedCsv.errors.length, 0);
}

describe('PapaParse', function() {
	it('synchronously parsed CSV should be correctly parsed', function() {
		assertLongSampleParsedCorrectly(Papa.parse(longSampleRawCsv));
	});

	it('Pause and resume works (Regression Test for Bug #636)', function(done) {
		this.timeout(30000);
		var mod200Rows = [
			["Etiam a dolor vitae est vestibulum","84","DEF"],
			["Etiam a dolor vitae est vestibulum","84","DEF"],
			["Lorem ipsum dolor sit","42","ABC"],
			["Etiam a dolor vitae est vestibulum","84","DEF"],
			["Etiam a dolor vitae est vestibulum","84"],
			["Lorem ipsum dolor sit","42","ABC"],
			["Etiam a dolor vitae est vestibulum","84","DEF"],
			["Etiam a dolor vitae est vestibulum","84","DEF"],
			["Lorem ipsum dolor sit","42","ABC"],
			["Lorem ipsum dolor sit","42"]
		];
		var stepped = 0;
		var dataRows = [];
		Papa.parse(fs.createReadStream(__dirname + '/verylong-sample.csv'), {
			step: function(results, parser) {
				stepped++;
				if (results)
				{
					parser.pause();
					parser.resume();
					if (results.data && stepped % 200 === 0) {
						dataRows.push(results.data);
					}
				}
			},
			complete: function() {
				assert.strictEqual(2001, stepped);
				assert.deepEqual(mod200Rows, dataRows);
				done();
			}
		});
	});

	it('asynchronously parsed CSV should be correctly parsed', function(done) {
		Papa.parse(longSampleRawCsv, {
			complete: function(parsedCsv) {
				assertLongSampleParsedCorrectly(parsedCsv);
				done();
			},
		});
	});

	it('asynchronously parsed streaming CSV should be correctly parsed', function(done) {
		Papa.parse(fs.createReadStream(__dirname + '/long-sample.csv', 'utf8'), {
			complete: function(parsedCsv) {
				assertLongSampleParsedCorrectly(parsedCsv);
				done();
			},
		});
	});

	it('reports the correct row number on FieldMismatch errors', function(done) {
		Papa.parse(fs.createReadStream(__dirname + '/verylong-sample.csv'), {
			header: true,
			fastMode: true,
			complete: function(parsedCsv) {
				assert.deepEqual(parsedCsv.errors, [
					{
						"type": "FieldMismatch",
						"code": "TooFewFields",
						"message": "Too few fields: expected 3 fields but parsed 2",
						"row": 498
					},
					{
						"type": "FieldMismatch",
						"code": "TooFewFields",
						"message": "Too few fields: expected 3 fields but parsed 2",
						"row": 998
					},
					{
						"type": "FieldMismatch",
						"code": "TooFewFields",
						"message": "Too few fields: expected 3 fields but parsed 2",
						"row": 1498
					},
					{
						"type": "FieldMismatch",
						"code": "TooFewFields",
						"message": "Too few fields: expected 3 fields but parsed 2",
						"row": 1998
					}
				]);
				assert.strictEqual(2000, parsedCsv.data.length);
				done();
			},
		});
	});

	it('piped streaming CSV should be correctly parsed', function(done) {
		var data = [];
		var readStream = fs.createReadStream(__dirname + '/long-sample.csv', 'utf8');
		var csvStream = readStream.pipe(Papa.parse(Papa.NODE_STREAM_INPUT));
		csvStream.on('data', function(item) {
			data.push(item);
		});
		csvStream.on('end', function() {
			assert.deepEqual(data[0], [
				'Grant',
				'Dyer',
				'Donec.elementum@orciluctuset.example',
				'2013-11-23T02:30:31-08:00',
				'2014-05-31T01:06:56-07:00',
				'Magna Ut Associates',
				'ljenkins'
			]);
			assert.deepEqual(data[7], [
				'Talon',
				'Salinas',
				'posuere.vulputate.lacus@Donecsollicitudin.example',
				'2015-01-31T09:19:02-08:00',
				'2014-12-17T04:59:18-08:00',
				'Aliquam Iaculis Incorporate',
				'Phasellus@Quisquetincidunt.example'
			]);
			done();
		});
	});


	it('piped streaming CSV should be correctly parsed when header is true', function(done) {
		var data = [];
		var readStream = fs.createReadStream(__dirname + '/sample-header.csv', 'utf8');
		var csvStream = readStream.pipe(Papa.parse(Papa.NODE_STREAM_INPUT, {header: true}));
		csvStream.on('data', function(item) {
			data.push(item);
		});
		csvStream.on('end', function() {
			assert.deepEqual(data[0], { title: 'test title 01', name: 'test name 01' });
			assert.deepEqual(data[1],  { title: '', name: 'test name 02' });
			done();
		});
	});

	it('should support pausing and resuming on same tick when streaming', function(done) {
		var rows = [];
		Papa.parse(fs.createReadStream(__dirname + '/long-sample.csv', 'utf8'), {
			chunk: function(results, parser) {
				rows = rows.concat(results.data);
				parser.pause();
				parser.resume();
			},
			error: function(err) {
				done(new Error(err));
			},
			complete: function() {
				assert.deepEqual(rows[0], [
					'Grant',
					'Dyer',
					'Donec.elementum@orciluctuset.example',
					'2013-11-23T02:30:31-08:00',
					'2014-05-31T01:06:56-07:00',
					'Magna Ut Associates',
					'ljenkins'
				]);
				assert.deepEqual(rows[7], [
					'Talon',
					'Salinas',
					'posuere.vulputate.lacus@Donecsollicitudin.example',
					'2015-01-31T09:19:02-08:00',
					'2014-12-17T04:59:18-08:00',
					'Aliquam Iaculis Incorporate',
					'Phasellus@Quisquetincidunt.example'
				]);
				done();
			}
		});
	});

	it('should support pausing and resuming asynchronously when streaming', function(done) {
		var rows = [];
		Papa.parse(fs.createReadStream(__dirname + '/long-sample.csv', 'utf8'), {
			chunk: function(results, parser) {
				rows = rows.concat(results.data);
				parser.pause();
				setTimeout(function() {
					parser.resume();
				}, 200);
			},
			error: function(err) {
				done(new Error(err));
			},
			complete: function() {
				assert.deepEqual(rows[0], [
					'Grant',
					'Dyer',
					'Donec.elementum@orciluctuset.example',
					'2013-11-23T02:30:31-08:00',
					'2014-05-31T01:06:56-07:00',
					'Magna Ut Associates',
					'ljenkins'
				]);
				assert.deepEqual(rows[7], [
					'Talon',
					'Salinas',
					'posuere.vulputate.lacus@Donecsollicitudin.example',
					'2015-01-31T09:19:02-08:00',
					'2014-12-17T04:59:18-08:00',
					'Aliquam Iaculis Incorporate',
					'Phasellus@Quisquetincidunt.example'
				]);
				done();
			}
		});
	});

	it('handles errors in beforeFirstChunk', function(done) {
		var expectedError = new Error('test');
		Papa.parse(fs.createReadStream(__dirname + '/long-sample.csv', 'utf8'), {
			beforeFirstChunk: function() {
				throw expectedError;
			},
			error: function(err) {
				assert.deepEqual(err, expectedError);
				done();
			}
		});
	});

	it('handles errors in chunk', function(done) {
		var expectedError = new Error('test');
		Papa.parse(fs.createReadStream(__dirname + '/long-sample.csv', 'utf8'), {
			chunk: function() {
				throw expectedError;
			},
			error: function(err) {
				assert.deepEqual(err, expectedError);
				done();
			}
		});
	});

	it('handles errors in step', function(done) {
		var expectedError = new Error('test');
		Papa.parse(fs.createReadStream(__dirname + '/long-sample.csv', 'utf8'), {
			step: function() {
				throw expectedError;
			},
			error: function(err) {
				assert.deepEqual(err, expectedError);
				done();
			}
		});
	});

	it('handles utf-8 BOM encoded files', function(done) {
		Papa.parse(utf8BomSampleRawCsv, {
			header: true,
			complete: function(parsedCsv) {
				assert.deepEqual(parsedCsv.data[0], { A: 'X', B: 'Y', C: 'Z' });
				done();
			}
		});
	});

	it('unparses cross-realm and subclass Dates as ISO strings', function() {
		class SubDate extends Date {}
		var crossRealmDate = vm.runInNewContext('new Date(0)');
		var crossRealmInvalidDate = vm.runInNewContext('new Date("not a date")');
		var spoofedDate = {};
		spoofedDate[Symbol.toStringTag] = 'Date';
		spoofedDate.toString = function() { return 'spoofed'; };
		var taggedDate = new Date(0);
		Object.defineProperty(taggedDate, Symbol.toStringTag, { value: 'Timestamp' });
		var taggedInvalidDate = new Date(NaN);
		Object.defineProperty(taggedInvalidDate, Symbol.toStringTag, { value: 'Timestamp' });

		var actual = Papa.unparse([
			[new Date(0)],
			[crossRealmDate],
			[new SubDate(0)],
			[new SubDate('not a date')],
			[crossRealmInvalidDate],
			[spoofedDate],
			[taggedDate],
			[taggedInvalidDate]
		]);

		assert.strictEqual(actual, [
			'1970-01-01T00:00:00.000Z',
			'1970-01-01T00:00:00.000Z',
			'1970-01-01T00:00:00.000Z',
			'',
			'',
			'spoofed',
			'1970-01-01T00:00:00.000Z',
			''
		].join('\r\n'));
	});

	it('applies backpressure to the source stream while paused in step mode', function(done) {
		var Readable = require('stream').Readable;
		var chunkSize = 16 * 1024;
		var totalChunks = 64;
		var rowText = 'alpha,beta,gamma\n';
		var rowsPerChunk = Math.floor(chunkSize / rowText.length);
		var chunkText = rowText.repeat(rowsPerChunk);
		var chunksPushed = 0;
		var rowsSeen = 0;
		var paused = false;

		var source = new Readable({
			highWaterMark: chunkSize,
			read: function() {
				if (chunksPushed >= totalChunks) {
					this.push(null);
					return;
				}
				chunksPushed++;
				this.push(chunkText);
			}
		});

		Papa.parse(source, {
			step: function(results, parser) {
				rowsSeen++;
				if (!paused) {
					paused = true;
					parser.pause();
					setTimeout(function() {
						try {
							assert.strictEqual(source.isPaused(), true);
							assert.ok(
								chunksPushed <= 3,
								'expected source backpressure while paused, but pushed ' + chunksPushed + ' of ' + totalChunks + ' chunks'
							);
							parser.resume();
						} catch (err) {
							source.destroy();
							done(err);
						}
					}, 100);
				}
			},
			error: function(err) {
				done(err);
			},
			complete: function() {
				try {
					assert.strictEqual(rowsSeen, totalChunks * rowsPerChunk);
					done();
				} catch (err) {
					done(err);
				}
			}
		});
	});

	it('applies backpressure to the source stream while paused in chunk mode', function(done) {
		var Readable = require('stream').Readable;
		var chunkSize = 16 * 1024;
		var totalChunks = 64;
		var rowText = 'alpha,beta,gamma\n';
		var rowsPerChunk = Math.floor(chunkSize / rowText.length);
		var chunkText = rowText.repeat(rowsPerChunk);
		var chunksPushed = 0;
		var rowsSeen = 0;
		var paused = false;

		var source = new Readable({
			highWaterMark: chunkSize,
			read: function() {
				if (chunksPushed >= totalChunks) {
					this.push(null);
					return;
				}
				chunksPushed++;
				this.push(chunkText);
			}
		});

		Papa.parse(source, {
			chunk: function(results, parser) {
				rowsSeen += results.data.length;
				if (!paused) {
					paused = true;
					parser.pause();
					setTimeout(function() {
						try {
							assert.strictEqual(source.isPaused(), true);
							assert.ok(
								chunksPushed <= 3,
								'expected source backpressure while paused, but pushed ' + chunksPushed + ' of ' + totalChunks + ' chunks'
							);
							parser.resume();
						} catch (err) {
							source.destroy();
							done(err);
						}
					}, 100);
				}
			},
			error: function(err) {
				done(err);
			},
			complete: function() {
				try {
					assert.strictEqual(rowsSeen, totalChunks * rowsPerChunk);
					done();
				} catch (err) {
					done(err);
				}
			}
		});
	});

	it('preserves all rows and keeps the source paused across per-row async pause/resume', function(done) {
		var Readable = require('stream').Readable;
		var chunks = [
			'a,b\n1,one\n2,two\n3,th',
			'ree\n4,four\n5,five\n',
			'6,six\n7,seven'
		];
		var index = 0;
		var resumeCalls = 0;
		var source = new Readable({
			highWaterMark: 16,
			read: function() {
				if (index < chunks.length) {
					this.push(chunks[index++]);
				} else {
					this.push(null);
				}
			}
		});
		var originalResume = source.resume.bind(source);
		source.resume = function() {
			resumeCalls++;
			return originalResume();
		};

		var rows = [];
		Papa.parse(source, {
			header: true,
			step: function(results, parser) {
				rows.push(results.data);
				parser.pause();
				setImmediate(function() {
					try {
						if (!source.readableEnded) {
							assert.strictEqual(source.isPaused(), true);
						}
						parser.resume();
					} catch (err) {
						source.destroy();
						done(err);
					}
				});
			},
			error: function(err) {
				done(err);
			},
			complete: function() {
				try {
					assert.deepEqual(rows, [
						{ a: '1', b: 'one' },
						{ a: '2', b: 'two' },
						{ a: '3', b: 'three' },
						{ a: '4', b: 'four' },
						{ a: '5', b: 'five' },
						{ a: '6', b: 'six' },
						{ a: '7', b: 'seven' }
					]);
					// Source should only be resumed between chunks, not on every row inside a chunk
					assert.ok(
						resumeCalls <= chunks.length + 1,
						'expected at most ' + (chunks.length + 1) + ' source.resume() calls, got ' + resumeCalls
					);
					done();
				} catch (err) {
					done(err);
				}
			}
		});
	});

	it('ReadableStreamStreamer pause and resume control the underlying stream', function() {
		var PassThrough = require('stream').PassThrough;
		var source = new PassThrough();
		var streamer = new Papa.ReadableStreamStreamer({});
		streamer.stream(source);

		assert.strictEqual(source.isPaused(), false);
		streamer.pause();
		assert.strictEqual(source.isPaused(), true);
		streamer.resume();
		assert.strictEqual(source.isPaused(), false);

		source.end();
	});
});
